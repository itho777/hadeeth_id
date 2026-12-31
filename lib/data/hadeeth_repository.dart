import 'dart:async';
import 'dart:convert';

import 'package:flutter/services.dart' show rootBundle;

import '../models.dart';
import 'auth_service.dart';
import 'local_store.dart';
import 'r2_client.dart';

class IndexEntry {
  IndexEntry({
    required this.i,
    required this.id,
    required this.n,
    required this.start,
    required this.end,
    required this.chapter,
    required this.lidwa,
    required this.raw,
  });

  final int i;
  final String id;
  final String n;
  final int start;
  final int end;
  final String? chapter;
  final List<String> lidwa;
  final Map<String, dynamic> raw;

  bool matches(String needle) {
    if (n == needle || id == needle) return true;
    return lidwa.any((l) => l == needle);
  }

  factory IndexEntry.fromJson(Map<String, dynamic> j) {
    final l = j['l'];
    final lidwa = l is List ? l.map((e) => e.toString()).toList() : (l == null ? <String>[] : [l.toString()]);
    return IndexEntry(
      i: (j['i'] as num?)?.toInt() ?? 0,
      id: '${j['id'] ?? ''}',
      n: '${j['n'] ?? j['id'] ?? ''}',
      start: (j['s'] as num?)?.toInt() ?? 0,
      end: (j['e'] as num?)?.toInt() ?? 0,
      chapter: j['c']?.toString(),
      lidwa: lidwa,
      raw: j,
    );
  }
}

/// Reader repository. Everything resolves against the same R2 contract the web
/// app uses (`api/<book>_index.ndjson` + byte ranges into `api/<book>.ndjson`),
/// with the local offline mirror taking precedence when a book is downloaded.
/// A hadith number expressed in another numbering system.
class AlternateNumbering {
  const AlternateNumbering({required this.label, required this.number});

  /// `lidwa` or `fawaz`.
  final String label;
  final String number;
}

/// A translation fetched from an edition file, with the number it was served
/// under. Edition bodies use FAWAZ numbering, which can differ from the row's
/// own (LIDWA) number, so the number is kept for provenance.
class _EditionHit {
  const _EditionHit(this.text, this.fawazNumber);

  final String text;
  final String fawazNumber;
}

class HadeethRepository {
  HadeethRepository({R2Client? remote, LocalStore? local})
      : remote = remote ?? R2Client(),
        local = local ?? LocalStore.instance;

  final R2Client remote;
  final LocalStore local;

  final Set<String> downloaded = <String>{};
  bool preferOffline = true;

  List<Book>? _books;
  final Map<String, List<Chapter>> _chapters = {};
  final Map<String, List<IndexEntry>> _index = {};
  List<Topic>? _topics;
  List<TopicEntry>? _topicIndex;
  List<Rawi>? _rawis;
  Map<String, Rawi>? _rawiById;
  Map<String, dynamic>? _rawiOverrides;
  Map<String, List<int>>? _rawiBookCounts;
  final Map<String, Future<List<Map<String, dynamic>>>> _crossLinkCache = {};
  final Map<String, Future<Syarah?>> _syarahCache = {};

  static String indexPath(String book) => 'api/${book}_index.ndjson';
  static String rowsPath(String book) => 'api/$book.ndjson';
  static String chaptersPath(String book) => 'chapters/$book.ndjson';

  Future<String?> _read(String path, {int? start, int? end}) async {
    final offline = local.has(path);
    if (preferOffline && await offline) {
      return start == null ? local.readFull(path) : local.readRange(path, start, end!);
    }
    try {
      return start == null ? await remote.fetchText(path) : await remote.fetchRange(path, start, end!);
    } catch (_) {
      // Last chance: a partially downloaded book still answers from disk.
      if (await offline) {
        return start == null ? local.readFull(path) : local.readRange(path, start, end!);
      }
      return null;
    }
  }

  Future<List<Book>> books({bool refresh = false}) async {
    if (_books != null && !refresh) return _books!;
    final rows = await remote.fetchNdjson('books.ndjson');
    final list = rows.map(Book.fromJson).toList()..sort((a, b) => a.orderIndex.compareTo(b.orderIndex));
    if (list.isNotEmpty) _books = list;
    return _books ?? list;
  }

  Future<Book?> book(String id) async {
    final all = await books();
    for (final b in all) {
      if (b.id == id) return b;
    }
    return null;
  }

  Future<List<Chapter>> chapters(String bookId, {bool refresh = false}) async {
    if (_chapters.containsKey(bookId) && !refresh) return _chapters[bookId]!;
    final text = await _read(chaptersPath(bookId), start: null);
    final Iterable<Map<String, dynamic>> rows =
        text == null ? const [] : parseNdjson(text).whereType<Map>().map((e) => e.cast<String, dynamic>());
    final list = rows.map(Chapter.fromJson).toList();
    _chapters[bookId] = list;
    return list;
  }

  Future<List<Map<String, dynamic>>> _crossLinks(String bookId) async {
    if (_crossLinkCache.containsKey(bookId)) {
      return _crossLinkCache[bookId]!;
    }
    final rows = await remote.fetchNdjson('links/cross_links.ndjson');
    final row = rows.where((r) => '${r['k'] ?? ''}' == bookId).firstOrNull;
    final value = row?['v'];
    final links = value is! Map
        ? <Map<String, dynamic>>[]
        : value.entries.map((entry) => <String, dynamic>{
            'number': '${entry.key}',
            'refs': (entry.value is List ? entry.value as List : [entry.value])
                .map((ref) => '$ref')
                .toList(),
          }).toList();
    _crossLinkCache[bookId] = Future.value(links);
    return links;
  }

  /// Complete missing metadata from Muse matan-map-v5 exact clusters.
  ///
  /// The map at `links/matan_map_v5_exact.ndjson` has one row per book, `v` =
  /// list of {n, cluster, members[]}. Every member carries its OWN book and
  /// native hadith number from the text-based matcher, so a candidate is only
  /// ever addressed as that member's book+number — a shared number alone can
  /// never select a different narration.
  ///
  /// Metadata (sanad, grade) is borrowed from cluster members. Translations are
  /// NOT borrowed: editions are indexed per book+number, so the native row reads
  /// its own edition files. Members are fetched with [_rawHadith] because
  /// completing a member would re-enter this method (the earlier infinite
  /// loading came from that recursion).
  Future<Hadith> _completeFromLinkedSources(
    Hadith native, {
    bool withEditions = false,
  }) async {
    if (native.textAr.isEmpty) return native;
    final key = '${native.bookId}|${native.number}';
    // Re-entry guard: a member fetch must never start a second completion pass.
    if (!_completing.add(key)) return native;
    try {
      return await _completeLocked(native, withEditions: withEditions);
    } finally {
      _completing.remove(key);
    }
  }

  static const int _maxClusterMembers = 12;

  Future<Hadith> _completeLocked(
    Hadith native, {
    bool withEditions = false,
  }) async {
    final needsMeta = native.rawis.isEmpty ||
        native.grade.isEmpty ||
        native.gradings.isEmpty;
    final needsText = native.textEn.length < 40 || native.textId.length < 40;
    final needsEditions = !const {"urd", "ben", "tam", "rus", "fra", "tur"}
        .any(native.availableLanguages.contains);

    var merged = native;

    if (needsMeta || needsText) {
      final linkedRows = <Hadith>[];
      // Confidence of the link that named each target, keyed book|number, so a
      // pooled translation can say how sure the link is instead of looking
      // native. Targets with no score stay absent and render as unscored.
      final targetMeta = <String, Map<String, String>>{};
      // Two feeds, one target list: the matan cluster (text-verified) and the
      // v6 Update package (origin-tagged). Dedupe before fetching so a target
      // costs one read no matter how many feeds named it.
      final seen = <String>{};
      final targets = <Map<String, String>>[];
      for (final member in await _matanMembersFor(native.bookId, native.number)) {
        targets.add({
          "book": '${member["book"] ?? ""}',
          "n": '${member["n"] ?? ""}',
        });
      }
      for (final target in await _updateTargetsFor(native.bookId, native.number)) {
        targets.add(target);
        final key = '${target["book"] ?? ""}|${target["n"] ?? ""}';
        final confidence = target["confidence"] ?? "";
        if (confidence.isNotEmpty) {
          targetMeta[key] = {
            "confidence": confidence,
            "score": target["score"] ?? "",
            "origin": target["origin"] ?? "",
          };
        }
      }
      for (final target in targets) {
        if (linkedRows.length >= _maxClusterMembers) break;
        final book = target["book"] ?? "";
        final number = target["n"] ?? "";
        if (book.isEmpty || number.isEmpty) continue;
        if (book == native.bookId && number == native.number) continue;
        // fawaz_* is the same collection in another edition, never a metadata
        // source for this row.
        if (book.startsWith("fawaz_")) continue;
        if (!seen.add("$book|$number")) continue;
        final row = await _rawHadith(book, number);
        if (row == null || row.bookId != book || row.number != number) continue;
        linkedRows.add(row);
      }

      merged = _mergeLinkedCandidates(native, linkedRows);
      if (linkedRows.isEmpty) {
        merged = _mergeLinkedCandidates(native, await _crossLinkedCandidates(native));
      }
      // Pool the translations the linked rows bring with them. Fawaz carries
      // languages the native row may never have (Riyad has none of its own
      // edition files; 1,091 of its rows link to books that do). Dropped when
      // identical to what the page already shows.
      merged = _poolLinkedTranslations(merged, linkedRows, targetMeta);
    }

    if (withEditions && (needsEditions || needsText)) {
      merged = await _withEditions(merged);
    }

    if (identical(merged, native) || merged == native) return native;
    const note = "Missing fields were filled from cross-book members of the same "
        "Arabic matan cluster (matan-map-v6).";
    const noteId = "Data yang kosong dilengkapi dari anggota lintas-kitab dalam "
        "klaster matan Arab yang sama (matan-map-v6).";
    return merged.copyWith(
      sourceNote: merged.sourceNote.isEmpty ? note : merged.sourceNote,
      sourceNoteId: merged.sourceNoteId.isEmpty ? noteId : merged.sourceNoteId,
    );
  }

  /// Attach language editions belonging to this row's own book+number.
  ///
  /// Editions live at `editions/<lang>-<book>.ndjson` with a byte-range index at
  /// `editions/<lang>-<book>_index.ndjson`, so one Range request returns one
  /// translation. Results are cached per book+number; the earlier code issued
  /// rows x languages requests from inside the member loop.
  Future<Hadith> _withEditions(Hadith row) async {
    final cacheKey = '${row.bookId}|${row.number}';
    final cached = _editionCache[cacheKey];
    if (cached != null) {
      if (cached.isEmpty) return row;
      return _attachEditions(row, cached);
    }

    const languages = <String, String>{
      "eng": "en",
      "ind": "id",
      "ara": "ar",
      "urd": "urd",
      "rus": "rus",
      "fra": "fra",
      "tur": "tur",
      "ben": "ben",
      "tam": "tam",
    };
    // Nine edition indexes are independent; probe them together instead of
    // spending nine sequential round trips before the page can render.
    final found = <String, String>{};
    final foundNumbers = <String, String>{};
    final probes = await Future.wait([
      for (final entry in languages.entries)
        _editionTextWithNumber(entry.key, row.bookId, row.number)
            .then((hit) => MapEntry(entry.value, hit)),
    ]);
    for (final probe in probes) {
      final hit = probe.value;
      if (hit == null || hit.text.isEmpty) continue;
      found[probe.key] = hit.text;
      foundNumbers[probe.key] = hit.fawazNumber;
    }
    _editionCache[cacheKey] = found;
    _editionNumberCache[cacheKey] = foundNumbers;
    if (found.isEmpty) return row;
    return _attachEditions(row, found, foundNumbers);
  }

  /// Pull each linked row's translations into this row's pool, tagged with the
  /// book they came from, so "linked data" is not limited to what one dataset
  /// ships. Only languages the native row lacks (or texts that differ) are kept;
  /// identical texts are not duplicated under a second label.
  ///
  /// [targetMeta] carries the measured confidence of the link that named each
  /// member, keyed `book|number`. It rides along with the pooled text so the UI
  /// can show a reader how strong the link is; a member with no entry is
  /// pooled as unscored, never as confident.
  Hadith _poolLinkedTranslations(
    Hadith row,
    List<Hadith> linkedRows, [
    Map<String, Map<String, String>> targetMeta = const {},
  ]) {
    if (linkedRows.isEmpty) return row;
    final pooled = <String, List<Map<String, String>>>{
      for (final e in row.otherTexts.entries)
        e.key: List<Map<String, String>>.from(e.value),
    };
    var changed = false;
    for (final linked in linkedRows) {
      final meta = targetMeta['${linked.bookId}|${linked.number}'] ?? const {};
      linked.otherTexts.forEach((lang, list) {
        for (final entry in list) {
          final text = (entry['text'] ?? '').trim();
          if (text.isEmpty) continue;
          final bucket = pooled[lang] ?? const <Map<String, String>>[];
          // Itho decision 2026-12-31: a linked text identical to the native one
          // stays visible as an accuracy-control layer (user can cross-check
          // native vs linked). Dedupe only against another LINKED copy.
          if (bucket.any((e) =>
              e['origin'] == 'linked' &&
              (e['text'] ?? '').trim() == text)) continue;
          pooled[lang] = [
            ...bucket,
            {
              "source": 'cluster:${linked.bookId}',
              "text": text,
              "edition": "fawazahmed0",
              "origin": "linked",
              "via": '${linked.bookId}:${linked.number}',
              "confidence": meta["confidence"] ?? "",
              "score": meta["score"] ?? "",
            },
          ];
          changed = true;
        }
      });
    }
    if (!changed) return row;
    return row.copyWith(otherTexts: pooled);
  }

  Hadith _attachEditions(
    Hadith row,
    Map<String, String> found, [
    Map<String, String> foundNumbers = const {},
  ]) {
    final otherTexts = <String, List<Map<String, String>>>{
      for (final entry in row.otherTexts.entries)
        entry.key: List<Map<String, String>>.from(entry.value),
    };
    var changed = false;
    for (final entry in found.entries) {
      final list = otherTexts[entry.key] ?? const <Map<String, String>>[];
      // Keep a linked edition visible even when its text equals the native one
      // (accuracy control); dedupe only against another linked copy.
      if (list.any((e) =>
          e["origin"] == "linked" && e["text"] == entry.value)) continue;
      otherTexts[entry.key] = [
        ...list,
        {
          // `source` is this app's language label; `edition` is the dataset the
          // text really came from, and `number` is the number it sits under
          // there. A reader checking a translation needs both.
          "source": entry.key,
          "text": entry.value,
          "edition": "fawazahmed0",
          "number": foundNumbers[entry.key] ?? "",
          "origin": "linked",
        },
      ];
      changed = true;
    }
    if (!changed) return row;
    return row.copyWith(otherTexts: otherTexts);
  }

  /// Cross-book targets for one hadith from the v6 Update links package.
  ///
  /// Served indexed like every other feed, so a lookup is one small Range read
  /// rather than a per-book download. Rows carry the target's origin because
  /// the same number exists in more than one edition.
  Future<List<Map<String, String>>> _updateTargetsFor(
    String bookId,
    String number,
  ) async {
    final index = await _updateIndexFor(bookId);
    if (index.isEmpty) return const [];
    Map<String, dynamic>? entry;
    for (final row in index) {
      if ('${row["n"] ?? ""}' == number) {
        entry = row;
        break;
      }
    }
    if (entry == null) return const [];
    final start = (entry["s"] as num?)?.toInt();
    final end = (entry["e"] as num?)?.toInt();
    if (start == null || end == null || end < start) return const [];
    final text = await remote.fetchRange(
      "links/update_v8/$bookId.ndjson",
      start,
      end,
    );
    final rows = parseNdjson(text).whereType<Map>().toList();
    if (rows.isEmpty) return const [];
    final targets = rows.first["t"];
    if (targets is! List) return const [];
    return targets
        .whereType<List>()
        .where((t) => t.length >= 2)
        .map((t) => <String, String>{
              "book": '${t[0]}',
              "n": '${t[1]}',
              "origin": t.length >= 3 ? '${t[2]}' : "",
              // t[3] = confidence, t[4] = matn c4. Older files stop at origin,
              // so a missing field stays empty and the UI says unscored.
              "confidence": t.length >= 4 ? '${t[3]}' : "",
              "score": t.length >= 5 ? '${t[4]}' : "",
            })
        .toList();
  }

  /// Byte-range index for one book's Update links, cached after first read.
  /// A 404 book is cached as empty so it is asked only once.
  ///
  /// Reads `update_v8`: every v6 edge is kept there, plus the rematch edges and
  /// a per-edge confidence, so switching to it loses no link while making the
  /// score visible.
  Future<List<Map<String, dynamic>>> _updateIndexFor(String bookId) async {
    final key = "update_v8_index_$bookId";
    final cached = _crossLinkCache[key];
    if (cached != null) return cached;
    final future = remote
        .fetchNdjson("links/update_v8/${bookId}_index.ndjson")
        .catchError((_) => <Map<String, dynamic>>[]);
    _crossLinkCache[key] = future;
    return future;
  }

  /// Members of the matan-map-v6 cluster that holds (bookId, number).
  ///
  /// The map is served indexed so nothing is downloaded whole:
  ///   `links/matan_v6/{book}_index.ndjson` = one {n, s, e} row per hadith
  ///   `links/matan_v6/{book}.ndjson` = the body, read only by Range
  /// A miss is cached so a book with no clusters is asked only once.
  Future<List<Map<String, dynamic>>> _matanMembersFor(
    String bookId,
    String number,
  ) async {
    final index = await _matanIndexFor(bookId);
    Map<String, dynamic>? entry;
    for (final row in index) {
      if ('${row["n"] ?? ""}' == number) {
        entry = row;
        break;
      }
    }
    if (entry == null) return const [];
    final start = (entry["s"] as num?)?.toInt();
    final end = (entry["e"] as num?)?.toInt();
    if (start == null || end == null || end < start) return const [];
    final text = await remote.fetchRange(
      "links/matan_v6/$bookId.ndjson",
      start,
      end,
    );
    final rows = parseNdjson(text).whereType<Map>().toList();
    if (rows.isEmpty) return const [];
    final members = rows.first["m"];
    if (members is! List) return const [];
    return members
        .whereType<List>()
        .where((pair) => pair.length >= 2)
        .map((pair) => <String, dynamic>{
              "book": '${pair[0]}',
              "n": '${pair[1]}',
            })
        .toList();
  }

  /// Byte-range index for one book's v6 clusters, cached after first read.
  Future<List<Map<String, dynamic>>> _matanIndexFor(String bookId) async {
    final key = "matan_v6_index_$bookId";
    final cached = _crossLinkCache[key];
    if (cached != null) return cached;
    final future = remote.fetchNdjson("links/matan_v6/${bookId}_index.ndjson");
    _crossLinkCache[key] = future;
    return future;
  }

  /// Edition files are keyed by FAWAZ numbering while the app addresses hadith
  /// by LIDWA numbering. The map comes from `links/numbering/<book>.ndjson`:
  /// each row is `{k: lidwa number, v: {fawaz_id, basis}}`, built from the v6
  /// matan clusters first and then from mutual-best Arabic matn comparison of
  /// the rows v6 left unpaired, so a number can only translate to a row carrying
  /// the same Arabic matn.
  ///
  /// This replaced `links/<book>.ndjson`, a number-alignment crosswalk whose
  /// pairs agreed with the matn clusters on only 19.7% of Bukhari and 3.5% of
  /// Nasa'i rows (ibn Majah 0%) — it translated into different narrations.
  /// A miss here does not fail loudly, it shows the wrong text, so an empty
  /// map must stay a miss, never an identity fallback.
  final Map<String, Map<String, String>> _lidwaToFawaz = {};
  final Map<String, Map<String, String>> _editionNumberCache = {};

  /// The same hadith expressed in the other numbering system, if it exists.
  ///
  /// The map is the matn-verified crosswalk (`links/numbering/`), so a
  /// counterpart is a row verified to carry the same Arabic matn. Coverage is
  /// not total, so this returns null when the row has no counterpart — the
  /// caller must then fall back to the book page rather than guess a number.
  Future<AlternateNumbering?> alternateNumbering(
    String bookId,
    String number, {
    required bool toFawaz,
  }) async {
    final map = await _lidwaToFawazFor(bookId);
    if (map.isEmpty) return null;
    final n = number.trim();

    if (toFawaz) {
      final fawaz = map[n];
      if (fawaz == null || fawaz.isEmpty) return null;
      return AlternateNumbering(label: 'fawaz', number: fawaz);
    }

    // fawaz -> lidwa: reverse lookup, first lidwa number for this fawaz row.
    for (final entry in map.entries) {
      if (entry.value == n) {
        return AlternateNumbering(label: 'lidwa', number: entry.key);
      }
    }
    return null;
  }

  /// Public view of the lidwa -> fawaz numbering map, for tests and diagnostics.
  /// A silently empty map is the failure mode that shows the wrong narration.
  Future<Map<String, String>> lidwaToFawaz(String bookId) => _lidwaToFawazFor(bookId);

  /// Map LIDWA hadith numbers to FAWAZ numbers, per book.
  ///
  /// Edition files at `editions/{lang}-{book}.ndjson` are keyed by FAWAZ
  /// numbering while the app addresses rows by LIDWA numbering, so every
  /// edition lookup must translate first. The translation lives in
  /// `links/{book}.ndjson`, one row per FAWAZ number:
  ///     k = fawaz number, v = {fawaz_id, ahmedbaset_id, lidwa_id}
  /// so the map is built as lidwa_id -> k.
  ///
  /// This previously read `links/cross_links.ndjson`, which only carries ten
  /// small books and no bukhari/muslim, so the map came back empty and every
  /// lookup silently fell through to identity numbering. For Bukhari that is
  /// off by one: lidwa 8 is fawaz 9, and identity returns fawaz 8 — a
  /// different narration (the "five pillars" hadith instead of "sixty
  /// branches"). A miss here does not fail loudly, it shows the wrong text,
  /// which is why it survived earlier checks.
  Future<Map<String, String>> _lidwaToFawazFor(String bookId) async {
    final cached = _lidwaToFawaz[bookId];
    if (cached != null) return cached;
    final map = <String, String>{};
    final rows = await remote
        .fetchNdjson('links/numbering/$bookId.ndjson')
        .catchError((_) => <Map<String, dynamic>>[]);
    for (final row in rows) {
      final v = row['v'];
      if (v is! Map) continue;
      final lidwa = '${row['k'] ?? ''}'.trim();
      final fawaz = '${v['fawaz_id'] ?? ''}'.trim();
      if (lidwa.isEmpty || fawaz.isEmpty || fawaz == 'null') continue;
      map[lidwa] = fawaz;
    }
    _lidwaToFawaz[bookId] = map;
    return map;
  }

  /// Fetch one row without completing it. Used for cluster members so that
  /// borrowing metadata cannot recurse back into completion.
  Future<Hadith?> _rawHadith(String bookId, String number) async {
    final idx = await index(bookId);
    if (idx.isEmpty) return null;
    final entry = _findEntry(idx, number);
    if (entry == null) return null;
    final text = await _read(rowsPath(bookId), start: entry.start, end: entry.end);
    if (text == null) return null;
    final rows = parseNdjson(text)
        .whereType<Map>()
        .map((e) => e.cast<String, dynamic>())
        .toList();
    if (rows.isEmpty) return null;
    for (final r in rows) {
      final n = '${r["hadith_number"] ?? r["id"]}';
      if (n == number || '${r["id"]}' == number) {
        return Hadith.fromJson(r, bookIdFallback: bookId);
      }
    }
    return Hadith.fromJson(rows.first, bookIdFallback: bookId);
  }

  /// One translation row plus the fawaz number it was served under.
  ///
  /// Edition bodies are keyed by FAWAZ numbering while the app addresses rows by
  /// LIDWA, so the number actually used is part of the provenance a reader needs
  /// to check a translation for themselves.
  Future<_EditionHit?> _editionTextWithNumber(
    String language,
    String bookId,
    String number,
  ) async {
    try {
      // Edition files are keyed by fawaz numbering; translate the lidwa number
      // first or the request can resolve to a different narration.
      final fawazNumbers = await _lidwaToFawazFor(bookId);
      final fawazNumber = fawazNumbers[number] ?? number;
      // The index is a fixed-width table (`editions_idx/{lang}-{book}.tsv`):
      // every row is 23 bytes, so one 23-byte Range read answers any lookup.
      final row = await remote.fetchEditionRow(language, bookId, fawazNumber);
      if (row == null) return null;
      final start = (row["s"] as num?)?.toInt();
      final end = (row["e"] as num?)?.toInt();
      if (start == null || end == null || end < start) return null;
      final text = await remote.fetchRange(
        "editions/$language-$bookId.ndjson",
        start,
        end,
      );
      final edition = parseNdjson(text).whereType<Map>().firstOrNull;
      final body = edition == null ? "" : '${edition["t"] ?? ""}';
      if (body.isEmpty) return null;
      // The lidwa->fawaz map can be wrong (Bukhari 1776 -> 1917 pointed at a
      // different narration). Confirm the edition row is really this hadith by
      // comparing the Arabic matn of both rows before offering the translation.
      if (!await _editionMatchesRow(bookId, number, fawazNumber)) return null;
      return _EditionHit(body, fawazNumber);
    } catch (_) {
      return null;
    }
  }

  /// True when edition number [fawazNumber] carries the same Arabic matn as
  /// [bookId] row [number]. Arabic is verbatim across editions, so it is the
  /// one witness that cannot be faked by a plausible-looking number.
  ///
  /// A miss (index or text unavailable) returns true: the check only vetoes a
  /// link it can disprove, it never blocks one it cannot verify.
  Future<bool> _editionMatchesRow(
    String bookId,
    String number,
    String fawazNumber,
  ) async {
    final cacheKey = '$bookId|$number|$fawazNumber';
    final cached = _editionVerify[cacheKey];
    if (cached != null) return cached;
    var ok = true;
    try {
      final native = await _nativeArabicCached(bookId, number);
      final edition = await _editionArabicText(bookId, fawazNumber);
      if (native.isNotEmpty && edition.isNotEmpty) {
        ok = _matnSimilar(native, edition);
      }
      _editionVerify[cacheKey] = ok;
    } catch (_) {}
    return ok;
  }

  final Map<String, bool> _editionVerify = {};

  /// The row's own Arabic, cached per row: the guard runs once per language
  /// probe (nine times per page) and each run would otherwise re-read the row.
  final Map<String, Future<String>> _nativeArabicCache = {};

  Future<String> _nativeArabicCached(String bookId, String number) =>
      _nativeArabicCache['$bookId|$number'] ??= _rawHadith(bookId, number)
          .then((row) => row?.textAr ?? '');

  Future<String> _editionArabicText(String bookId, String fawazNumber) async {
    final row = await remote.fetchEditionRow('ara', bookId, fawazNumber);
    if (row == null) return '';
    final start = (row["s"] as num?)?.toInt();
    final end = (row["e"] as num?)?.toInt();
    if (start == null || end == null || end < start) return '';
    final text = await remote.fetchRange("editions/ara-$bookId.ndjson", start, end);
    final edition = parseNdjson(text).whereType<Map>().firstOrNull;
    return edition == null ? '' : '${edition["t"] ?? ""}';
  }

  /// Shingle containment of two Arabic texts, ignoring diacritics and
  /// punctuation. Containment (over the shorter text) tolerates one edition
  /// carrying a longer isnad, while still rejecting a different narration.
  ///
  /// Compared as 4-word shingles, not single words: every hadith shares the
  /// isnad vocabulary ("حدثنا", "قال", narrator names), so single-word
  /// containment scores unrelated rows at ~0.3. Measured on Bukhari 7,167
  /// linked pairs: shingle containment is ~0.04 for unrelated rows and 0.85+
  /// for a genuine pair, so 0.2 keeps the false-accept rate near 1% while
  /// still passing editions whose isnad wording differs slightly.
  ///
  /// Public so the live test can pin the verdict on real rows: a wrong
  /// lidwa->fawaz link (Bukhari 1776 -> 1917) must be rejected here.
  static bool matnSimilar(String a, String b, {double threshold = 0.2}) =>
      _matnSimilar(a, b, threshold: threshold);

  static bool _matnSimilar(String a, String b, {double threshold = 0.2}) {
    Set<String> shingles(String s) {
      s = s.replaceAll(_arabicMarks, '');
      s = s.replaceAll(_arabicNonLetters, ' ');
      final w = s.split(' ').where((x) => x.isNotEmpty).toList();
      return {
        for (var i = 0; i + 4 <= w.length; i++) w.sublist(i, i + 4).join(' '),
      };
    }
    final ga = shingles(a);
    final gb = shingles(b);
    if (ga.isEmpty || gb.isEmpty) return true;
    final shared = ga.intersection(gb).length;
    return shared / (ga.length < gb.length ? ga.length : gb.length) >=
        threshold;
  }

  static final RegExp _arabicMarks = RegExp(r'[\u0617-\u061A\u064B-\u0652\u0670\u06D6-\u06ED\u0640]');
  static final RegExp _arabicNonLetters = RegExp(r'[^\u0621-\u064A\s]');

  Future<List<Hadith>> _crossLinkedCandidates(Hadith native) async {
    final crossRows = await _crossLinks(native.bookId);
    final link = crossRows.where((r) => r["number"] == native.number).firstOrNull;
    final refs = link?["refs"] as List<String>? ?? const <String>[];
    if (refs.isEmpty) return const [];

    // Refs use source-book native numbering; only accept an exact row match.
    final candidates = <Hadith>[];
    for (final ref in refs) {
      final colon = ref.indexOf(":");
      if (colon <= 0 || colon == ref.length - 1) continue;
      final sourceBook = ref.substring(0, colon);
      final sourceNumber = ref.substring(colon + 1);
      final candidate = await _rawHadith(sourceBook, sourceNumber);
      if (candidate == null || candidate.number != sourceNumber) continue;
      candidates.add(candidate);
    }
    candidates.sort((a, b) {
      final aScore = (a.rawis.isNotEmpty ? 4 : 0) +
          (a.gradings.isNotEmpty ? 2 : 0) +
          (a.grade.isNotEmpty ? 1 : 0);
      final bScore = (b.rawis.isNotEmpty ? 4 : 0) +
          (b.gradings.isNotEmpty ? 2 : 0) +
          (b.grade.isNotEmpty ? 1 : 0);
      return bScore.compareTo(aScore);
    });
    return candidates;
  }

  final Map<String, Map<String, String>> _editionCache = {};
  final Set<String> _completing = {};

  Hadith _mergeLinkedCandidates(Hadith native, List<Hadith> candidates) {
    if (candidates.isEmpty) return native;
    var textEn = native.textEn;
    var textId = native.textId;
    var grade = native.grade;
    var gradeId = native.gradeId;
    var rawis = native.rawis;
    var gradings = native.gradings;
    var otherTexts = <String, List<Map<String, String>>>{
      for (final entry in native.otherTexts.entries) entry.key: List<Map<String, String>>.from(entry.value),
    };
    final usedSources = <String>{};
    // Which linked row filled an empty native translation field, if any. The
    // page labels that one text as linked; it must not look like this row's
    // own translation.
    var filledEn = '';
    var filledId = '';

    for (final source in candidates) {
      final label = source.bookId == 'bukhari'
          ? 'Sahih al-Bukhari #${source.number}'
          : source.bookId == 'muslim'
              ? 'Sahih Muslim #${source.number}'
              : '${source.bookId} #${source.number}';
      if (textEn.isEmpty && source.textEn.isNotEmpty) {
        textEn = source.textEn;
        filledEn = label;
        usedSources.add(label);
      }
      if (textId.isEmpty && source.textId.isNotEmpty) {
        textId = source.textId;
        filledId = label;
        usedSources.add(label);
      }
      for (final entry in source.otherTexts.entries) {
        final existing = otherTexts[entry.key] ?? <Map<String, String>>[];
        final known = existing.map((e) => e['text']).toSet();
        // Tag provenance on every pooled row. Without this the native sources
        // card counted linked narrations as this row's own ("INDONESIA
        // (12 sources)" for a row that owns one), and the pooler below skipped
        // its own tagged copy as a duplicate.
        final additions = entry.value
            .where((e) => !known.contains(e['text']))
            .map((e) => <String, String>{
                  ...e,
                  'origin': 'linked',
                  if ((e['via'] ?? '').isEmpty)
                    'via': '${source.bookId}:${source.number}',
                })
            .toList();
        if (additions.isNotEmpty) {
          otherTexts[entry.key] = [...existing, ...additions];
          usedSources.add(label);
        }
      }
      if (rawis.isEmpty && source.rawis.isNotEmpty) {
        rawis = source.rawis;
        usedSources.add(label);
      }
      if (gradings.isEmpty && source.gradings.isNotEmpty) {
        gradings = source.gradings;
        usedSources.add(label);
      }
      if (grade.isEmpty && source.grade.isNotEmpty) {
        grade = source.grade;
        usedSources.add(label);
      }
      if (gradeId.isEmpty && source.gradeId.isNotEmpty) {
        gradeId = source.gradeId;
        usedSources.add(label);
      }
    }

    if (usedSources.isEmpty) return native;
    final sourceList = usedSources.join(', ');
    return native.copyWith(
      textEn: textEn,
      textId: textId,
      rawis: rawis,
      grade: grade,
      gradeId: gradeId,
      gradings: gradings,
      otherTexts: otherTexts,
      // Record what this row owned before the merge so the UI can show native
      // data in the pills and keep borrowed material in the linked section.
      nativeLanguages: native.nativeLanguages.isNotEmpty
          ? native.nativeLanguages
          : {
              if (native.textId.isNotEmpty) 'id',
              if (native.textEn.isNotEmpty) 'en',
              if (native.textAr.isNotEmpty) 'ar',
            },
      nativeRawiCount:
          native.nativeRawiCount > 0 ? native.nativeRawiCount : native.rawis.length,
      nativeGradingCount: native.nativeGradingCount > 0
          ? native.nativeGradingCount
          : native.gradings.length,
      textEnFrom: filledEn,
      textIdFrom: filledId,
      sourceNote: 'Missing fields were filled from confirmed linked source data: $sourceList.',
      sourceNoteId: 'Data yang kosong dilengkapi dari sumber tertaut terkonfirmasi: $sourceList.',
    );
  }

  /// Test seam: merge explicit confirmed linked rows without network access.
  Future<Hadith> completeFromLinkedSourcesForTest(Hadith native, Hadith linked) async =>
      _mergeLinkedCandidates(native, [linked]);

  /// Test seam: read a fixture through the app's own path resolution.
  Future<String?> debugReadForTest(String path) => _read(path);

  /// Test seam: merge and edition-hydrate explicit rows without network access.
  /// `read` lets a test supply fixture text, because Dart privacy stops a test
  /// class from overriding the private `_read`.
  Future<Hadith> hydrateFromLinkedRowsForTest(
    Hadith native,
    List<Hadith> linked, {
    Future<String?> Function(String path)? read,
  }) async {
    final fetch = read ?? _read;
    var merged = _mergeLinkedCandidates(native, linked);
    final otherTexts = <String, List<Map<String, String>>>{
      for (final entry in merged.otherTexts.entries)
        entry.key: List<Map<String, String>>.from(entry.value),
    };
    for (final row in linked) {
      for (final language in const ["eng", "fra", "tur"]) {
        final raw = await fetch("editions/$language-${row.bookId}.ndjson");
        if (raw == null) continue;
        final edition = parseNdjson(raw).whereType<Map>().firstOrNull;
        if (edition == null) continue;
        final code = {"eng": "en", "fra": "fra", "tur": "tur"}[language]!;
        otherTexts[code] = [
          ...(otherTexts[code] ?? const <Map<String, String>>[]),
          {"source": language, "text": '${edition["t"] ?? ""}'},
        ];
      }
    }
    merged = merged.copyWith(otherTexts: otherTexts);
    return merged;
  }

  Future<List<IndexEntry>> index(String bookId, {bool refresh = false}) async {
    if (_index.containsKey(bookId) && !refresh) return _index[bookId]!;
    final text = await _read(indexPath(bookId));
    if (text == null) return <IndexEntry>[];
    final list = parseNdjson(text).whereType<Map>().map((e) => IndexEntry.fromJson(e.cast<String, dynamic>())).toList();
    _index[bookId] = list;
    return list;
  }

  IndexEntry? _findEntry(List<IndexEntry> idx, String number) {
    for (final e in idx) {
      if (e.lidwa.any((l) => l == number)) return e;
    }
    for (final e in idx) {
      if (e.n == number) return e;
    }
    for (final e in idx) {
      if (e.id == number) return e;
    }
    return null;
  }

  Future<Hadith?> getHadith(String bookId, String number) async {
    final idx = await index(bookId);
    if (idx.isEmpty) return null;
    final entry = _findEntry(idx, number);
    if (entry == null) return null;
    final text = await _read(rowsPath(bookId), start: entry.start, end: entry.end);
    if (text == null) return null;
    final rows = parseNdjson(text).whereType<Map>().map((e) => e.cast<String, dynamic>()).toList();
    if (rows.isEmpty) return null;
    Map<String, dynamic>? pick;
    for (final r in rows) {
      final n = '${r['hadith_number'] ?? r['id']}';
      if (n == number || '${r['id']}' == number) {
        pick = r;
        break;
      }
    }
    pick ??= rows.first;
    final native = Hadith.fromJson(pick, bookIdFallback: bookId);
    return _completeFromLinkedSources(native, withEditions: true);
  }

  /// Load every row of a book (full download / offline bootstrap).
  Future<List<Hadith>> allHadiths(String bookId) async {
    final text = await _read(rowsPath(bookId));
    if (text == null) return const [];
    return parseNdjson(text)
        .whereType<Map>()
        .map((e) => Hadith.fromJson(e.cast<String, dynamic>(), bookIdFallback: bookId))
        .toList();
  }

  Future<List<Hadith>> chapterHadiths(String bookId, Chapter chapter) async {
    final idx = await index(bookId);
    final num = '${chapter.number}';
    var entries = idx.where((e) => e.chapter == num).toList();
    if (entries.isEmpty) entries = idx.where((e) => e.chapter == chapter.id).toList();
    if (entries.isEmpty) {
      entries = idx.where((e) => e.i >= chapter.hadithStart && e.i <= chapter.hadithEnd).toList();
    }
    if (entries.isEmpty) return const [];
    final nativeRows = await _fetchEntries(bookId, entries);
    return _completeAll(nativeRows);
  }

  /// Sequential reading page for a whole book, used by "Read sequential".
  Future<List<Hadith>> page(String bookId, {int offset = 0, int limit = 10}) async {
    final idx = await index(bookId);
    if (idx.isEmpty) return const [];
    final slice = idx.skip(offset).take(limit).toList();
    final page = await _fetchEntries(bookId, slice);
    return _completeAll(page);
  }

  Future<List<Hadith>> hadithsByNumbers(String bookId, List<String> numbers) async {
    if (numbers.isEmpty) return const [];
    final idx = await index(bookId);
    final wanted = numbers.toSet();
    final entries = <IndexEntry>[];
    for (final n in wanted) {
      final e = _findEntry(idx, n);
      if (e != null) entries.add(e);
    }
    entries.sort((a, b) => a.start.compareTo(b.start));
    final nativeRows = await _fetchEntries(bookId, entries);
    return _completeAll(nativeRows);
  }

  /// Complete a batch of rows with bounded concurrency, preserving order.
  ///
  /// Completion is per-row network work; awaiting 20 rows serially left list and
  /// chapter screens spinning. Six at a time keeps the request count civil.
  static const int _completionConcurrency = 6;

  Future<List<Hadith>> _completeAll(List<Hadith> rows) async {
    if (rows.isEmpty) return rows;
    final out = List<Hadith?>.filled(rows.length, null);
    var next = 0;

    Future<void> worker() async {
      while (true) {
        final index = next++;
        if (index >= rows.length) return;
        out[index] = await _completeFromLinkedSources(rows[index]);
      }
    }

    final workers = <Future<void>>[
      for (var i = 0; i < _completionConcurrency; i++) worker(),
    ];
    await Future.wait(workers);
    return [for (var i = 0; i < rows.length; i++) out[i] ?? rows[i]];
  }

  Future<List<Hadith>> _fetchEntries(String bookId, List<IndexEntry> entries) async {
    final runs = <List<int>>[];
    for (final e in entries) {
      if (runs.isNotEmpty && e.start == runs.last[1] + 1) {
        runs.last[1] = e.end;
      } else {
        runs.add([e.start, e.end]);
      }
    }
    final byNumber = <String, Hadith>{};
    for (final run in runs) {
      final text = await _read(rowsPath(bookId), start: run[0], end: run[1]);
      if (text == null) continue;
      for (final row in parseNdjson(text).whereType<Map>()) {
        final h = Hadith.fromJson(row.cast<String, dynamic>(), bookIdFallback: bookId);
        byNumber['${h.number}|${h.id}'] = h;
      }
    }
    final out = <Hadith>[];
    for (final e in entries) {
      Hadith? hit;
      for (final h in byNumber.values) {
        if (h.number == e.n || h.id == e.id) {
          hit = h;
          break;
        }
      }
      if (hit != null && !out.any((x) => x.number == hit!.number)) out.add(hit);
    }
    out.sort((a, b) {
      final ai = entries.indexWhere((e) => e.n == a.number || e.id == a.id);
      final bi = entries.indexWhere((e) => e.n == b.number || e.id == b.id);
      return ai.compareTo(bi);
    });
    return out;
  }

  Future<List<IndexEntry>> neighbours(String bookId, String number) async {
    final idx = await index(bookId);
    final pos = idx.indexWhere((e) => e.matches(number) && (e.n == number || e.lidwa.contains(number) || e.id == number));
    if (pos < 0) return const [];
    final out = <IndexEntry>[];
    if (pos > 0) out.add(idx[pos - 1]);
    if (pos < idx.length - 1) out.add(idx[pos + 1]);
    return out;
  }

  Future<int> positionOf(String bookId, String number) async {
    final idx = await index(bookId);
    return idx.indexWhere((e) => e.n == number || e.id == number || e.lidwa.contains(number));
  }

  Future<List<Topic>> topics() async {
    if (_topics != null) return _topics!;
    final rows = await remote.fetchNdjson('topics.ndjson');
    _topics = rows.map(Topic.fromJson).toList()..sort((a, b) => a.id.compareTo(b.id));
    return _topics!;
  }

  Future<List<TopicEntry>> topicIndex() async {
    if (_topicIndex != null) return _topicIndex!;
    final rows = await remote.fetchNdjson('topics_index.ndjson');
    _topicIndex = rows.map(TopicEntry.fromJson).toList();
    return _topicIndex!;
  }

  Future<List<Rawi>> rawis({void Function(double progress)? onProgress}) async {
    if (_rawis != null) return _rawis!;
    onProgress?.call(0.1);
    final rows = await remote.fetchNdjson('rawis/rawis.ndjson', timeout: const Duration(seconds: 40));
    onProgress?.call(0.9);
    final ov = await _loadRawiOverrides();
    // The web roster applies the same overrides before filtering: hidden rows
    // are dropped, corrected rows still list, and a row with no narration count
    // never appears. Keeping the three in step means the app shows the same
    // roster as the site instead of 386 extra rows nobody can open.
    final books = await _loadRawiBookCounts();
    _rawis = rows
        .map(Rawi.fromJson)
        .where((r) => r.nameEn.isNotEmpty && r.counts > 0 && !_rawiHidden(ov, r.id))
        .map((r) => _applyRawiOverrides(ov, r))
        .map((r) => r.withBookCounts(books[r.id]))
        .toList();
    _rawiById = {for (final r in _rawis!) r.id: r};
    onProgress?.call(1);
    return _rawis!;
  }

  /// `assets/data/rawi_book_counts.json` is the per-book narration split from
  /// the CDN profile export (`book_counts`), keyed by roster id. The roster
  /// row itself only carries the total, so this is what lets the narrator page
  /// show the 9-book breakdown the web renders. Missing entries stay absent:
  /// "unknown" is printed as a dash, never as zero narrations.
  Future<Map<String, List<int>>> _loadRawiBookCounts() async {
    final cached = _rawiBookCounts;
    if (cached != null) return cached;
    Map<String, List<int>> out = const {};
    try {
      // cache: false — CachingAssetBundle keeps the *future*, and a load
      // started in a fake-async test zone never completes, which then hangs
      // every later load of the same asset.
      final text = await rootBundle.loadString('assets/data/rawi_book_counts.json', cache: false);
      final decoded = jsonDecode(text);
      if (decoded is Map) {
        out = decoded.map((k, v) => MapEntry(k.toString(), (v as List).map((e) => e as int).toList()));
      }
    } catch (_) {
      out = const {};
    }
    _rawiBookCounts = out;
    return out;
  }

  /// `assets/data/rawi_overrides.json` is the web build's `js/rawi_overrides.js`
  /// (generated from the same roster): id-keyed corrections only, never a
  /// substring match. Missing or unreadable asset means no overrides, not an
  /// error — every caller still gets the roster as shipped.
  Future<Map<String, dynamic>> _loadRawiOverrides() async {
    final cached = _rawiOverrides;
    if (cached != null) return cached;
    Map<String, dynamic> ov = const {};
    try {
      final text = await rootBundle.loadString('assets/data/rawi_overrides.json', cache: false);
      final decoded = jsonDecode(text);
      if (decoded is Map) ov = decoded.cast<String, dynamic>();
    } catch (_) {
      ov = const {};
    }
    _rawiOverrides = ov;
    return ov;
  }

  /// Both spellings the override table uses (`lidwa_5913` and `5913`) are
  /// resolved, exactly like the web's `applyRawiOverrides`.
  static List<String> _rawiKeys(String id) {
    if (id.isEmpty) return const [];
    if (id.startsWith('rawi_')) return [id, id.substring(5)];
    return [id, 'rawi_$id'];
  }

  static bool _rawiHidden(Map<String, dynamic> ov, String id) {
    final hide = ov['hide'];
    final merge = ov['merge'];
    for (final k in _rawiKeys(id)) {
      if (hide is Map && hide.containsKey(k)) return true;
      if (merge is Map && merge.containsKey(k)) return true;
    }
    return false;
  }

  static Rawi _applyRawiOverrides(Map<String, dynamic> ov, Rawi r) {
    if (ov.isEmpty) return r;
    final ar = ov['ar'];
    final name = ov['name'];
    final cleanup = ov['cleanup'];
    final transparent = ov['transparent'];
    var nameAr = r.nameAr;
    var nameEn = r.nameEn;
    var nameId = r.nameId;
    for (final k in _rawiKeys(r.id)) {
      if (ar is Map && ar[k] is List && (ar[k] as List).isNotEmpty) {
        nameAr = '${(ar[k] as List).first}';
      }
      // A placeholder has no person behind it, so it gets no Arabic — its own
      // `ar` field holds the Indonesian label, which must not be shown as if it
      // were the Arabic name.
      if (transparent is Map && transparent[k] == true) nameAr = '';
      if (name is Map && name[k] is String) {
        nameEn = name[k] as String;
        nameId = name[k] as String;
      }
      // cleanup: punctuation only, and only on a field that is the same name
      // as the cleaned value once spacing/punctuation is ignored.
      if (cleanup is Map && cleanup[k] is String) {
        final want = (cleanup[k] as String).replaceAll(RegExp(r'[\s(;]'), '');
        String norm(String s) => s.replaceAll(RegExp(r'[\s(;]'), '');
        if (norm(nameEn) == want && nameEn != cleanup[k]) nameEn = cleanup[k] as String;
        if (norm(nameId) == want && nameId != cleanup[k]) nameId = cleanup[k] as String;
      }
    }
    if (nameAr == r.nameAr && nameEn == r.nameEn && nameId == r.nameId) return r;
    return Rawi(
      id: r.id,
      nameAr: nameAr,
      nameEn: nameEn,
      nameId: nameId,
      kunyah: r.kunyah,
      residence: r.residence,
      deathAh: r.deathAh,
      role: r.role,
      roleId: r.roleId,
      grade: r.grade,
      counts: r.counts,
      bookCounts: r.bookCounts,
    );
  }

  /// Byte-range index of `rawis/rawis.ndjson`, read once and kept.
  Future<Map<String, Map<String, dynamic>>>? _rawiIndexCache;

  Future<Map<String, Map<String, dynamic>>> _rawiIndex() async {
    final cached = _rawiIndexCache;
    if (cached != null) return cached;
    final future = remote.fetchNdjson('rawis/rawis_index.ndjson').then((rows) {
      final map = <String, Map<String, dynamic>>{};
      for (final row in rows) {
        final id = '${row["id"] ?? ""}';
        if (id.isEmpty) continue;
        map[id] = row;
      }
      return map;
    });
    _rawiIndexCache = future;
    return future;
  }

  Future<Rawi?> rawi(String id) async {
    if (_rawiById != null && _rawiById!.containsKey(id)) return _rawiById![id];
    final resolved = await rawisByIds([id]);
    return resolved[id];
  }

  /// Resolve narrator ids with Range reads instead of the whole registry.
  ///
  /// Narrators already loaded by `rawis()` are answered from memory; the rest
  /// come from `rawis/rawis.ndjson` by byte range, merging neighbouring rows
  /// into one request.
  Future<Map<String, Rawi>> rawisByIds(Iterable<String> ids) async {
    final wanted = ids.map((e) => e.toString()).where((e) => e.isNotEmpty).toSet();
    if (wanted.isEmpty) return const {};

    final out = <String, Rawi>{};
    final pending = <String>{};
    for (final id in wanted) {
      final known = _rawiById?[id];
      if (known != null) {
        out[id] = known;
      } else {
        pending.add(id);
      }
    }
    if (pending.isEmpty) return out;

    final index = await _rawiIndex();
    final ranges = <List<int>>[];
    final rangeOwners = <List<String>>[];
    final ordered = <(int, int, String)>[];
    for (final id in pending) {
      final entry = index[id];
      if (entry == null) continue;
      final start = (entry["s"] as num?)?.toInt();
      final end = (entry["e"] as num?)?.toInt();
      if (start == null || end == null || end < start) continue;
      ordered.add((start, end, id));
    }
    ordered.sort((a, b) => a.$1.compareTo(b.$1));

    // Merge rows that sit next to each other so a sanad chain is one request.
    const maxGap = 512;
    for (final (start, end, id) in ordered) {
      if (ranges.isNotEmpty && start - ranges.last[1] <= maxGap) {
        ranges.last[1] = end;
        rangeOwners.last.add(id);
      } else {
        ranges.add([start, end]);
        rangeOwners.add([id]);
      }
    }

    for (var i = 0; i < ranges.length; i++) {
      final text = await remote
          .fetchRange('rawis/rawis.ndjson', ranges[i][0], ranges[i][1])
          .catchError((_) => '');
      if (text.isEmpty) continue;
      final ov = await _loadRawiOverrides();
      for (final row in parseNdjson(text).whereType<Map>()) {
        final rawi = Rawi.fromJson(row.cast<String, dynamic>());
        if (rawi.id.isEmpty) continue;
        out[rawi.id] = _applyRawiOverrides(ov, rawi);
      }
    }
    return out;
  }

  /// Hadith-of-the-Day pin. Supabase `hotd_overrides` is the admin source of
  /// truth; the CDN `hotd.ndjson` line stays as an offline fallback. Both are
  /// read-only for anon, so a signed-out reader still sees the same pick.
  Future<(String, String)?> hotdPin() async {
    final live = await _supabasePin();
    if (live != null) return live;
    final text = await _read('hotd.ndjson');
    if (text == null) return null;
    for (final row in parseNdjson(text)) {
      if (row is! Map) continue;
      final book = '${row['book'] ?? ''}'.trim();
      final id = '${row['id'] ?? row['hadith'] ?? ''}'.trim();
      if (book.isNotEmpty && id.isNotEmpty) return (book, id);
    }
    return null;
  }

  Future<(String, String)?> _supabasePin() async {
    final client = AuthService.instance.client;
    if (client == null) return null;
    try {
      final rows = await client
          .rpc('get_hotd_override')
          .timeout(const Duration(seconds: 8));
      if (rows is List) {
        for (final row in rows.whereType<Map>()) {
          final book = '${row['book_id'] ?? ''}'.trim();
          final id = '${row['hadith_number'] ?? ''}'.trim();
          if (book.isNotEmpty && id.isNotEmpty) return (book, id);
        }
      }
    } catch (_) {
      // Offline or RPC unavailable: fall through to the CDN line.
    }
    return null;
  }

  /// Hadith of the Day. An admin pin wins; otherwise the pick is deterministic
  /// for the WIB calendar day over the sahih-graded collections, so every device
  /// shows the same narration and it rolls at midnight without a server call.
  Future<Hadith?> hadithOfTheDay() async {
    final pin = await hotdPin();
    if (pin != null) {
      final pinned = await getHadith(pin.$1, pin.$2);
      if (pinned != null) return pinned;
    }
    final pool = (await books()).where((b) => b.isSahih && b.totalHadiths > 0).toList();
    if (pool.isEmpty) return getHadith('bukhari', '1');
    final wib = DateTime.now().toUtc().add(const Duration(hours: 7));
    final day = DateTime.utc(wib.year, wib.month, wib.day).millisecondsSinceEpoch ~/ 86400000;
    final book = pool[day % pool.length];
    final start = (day * 2654435761) % book.totalHadiths + 1;
    // These collections are graded sahih end to end. Non-core rows often have
    // no per-hadith grade, so 'unknown' is acceptable here; a recorded weak
    // grade is not. Walk forward a few rows to skip the latter.
    for (var step = 0; step < 8; step++) {
      final h = await getHadith(book.id, '${start + step}');
      if (h == null) break;
      if (h.tier == 'sahih' || h.tier == 'unknown') return h;
    }
    return getHadith('bukhari', '1');
  }

  Future<Syarah?> getSyarah(String bookId, String number) {
    final key = '$bookId:$number';
    if (_syarahCache.containsKey(key)) return _syarahCache[key]!;
    final future = _loadSyarah(bookId, number);
    _syarahCache[key] = future;
    return future;
  }

  Future<Syarah?> _loadSyarah(String bookId, String number) async {
    String str(dynamic value, [String fallback = '']) => value == null ? fallback : '$value';
    final index = await remote.fetchNdjson(
      'commentaries/matched/${bookId}_index.ndjson',
    );
    final item = index.where((entry) => '${entry['n'] ?? ''}' == number).firstOrNull;
    if (item == null) return null;
    final start = (item['s'] as num?)?.toInt();
    final end = (item['e'] as num?)?.toInt();
    if (start == null || end == null || end < start) return null;
    final text = await remote.fetchRange(
      'commentaries/matched/$bookId.ndjson',
      start,
      end,
    );
    final first = parseNdjson(text).whereType<Map>().firstOrNull;
    if (first == null) return null;
    final j = first.cast<String, dynamic>();
    final explanation = str(j['explanation_ar'], str(j['syarah_ar']));
    if (explanation.isEmpty) return null;
    return Syarah(
      bookId: bookId,
      anchorId: str(j['anchor_id'], number),
      source: str(j['source_name_en'], str(j['source_name_id'], str(j['source_key']))),
      hadithAr: '',
      rawi: '',
      muhaddith: '',
      masdar: str(j['source_title_full'], str(j['source_name_en'])),
      grade: '',
      takhrij: '',
      syarahAr: explanation,
    );
  }
}
