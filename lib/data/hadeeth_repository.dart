import 'dart:async';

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

  /// Complete missing fields from the Arabic matan map, then curated refs.
  ///
  /// Primary source is Muse matan-map-v5 (exact tier), published as
  /// `links/matan_map_v5_exact.ndjson`: one row per book, `v` = list of
  /// {n, cluster, members[]} where every member carries its OWN book and native
  /// hadith number as produced by the text-based matcher. A candidate is fetched
  /// by that member's book+number and accepted only when the row really belongs
  /// to it, so a shared number can never select a different narration.
  Future<Hadith> _completeFromLinkedSources(Hadith native) async {
    final wantsLinkedData = native.rawis.isEmpty ||
        native.grade.isEmpty ||
        native.gradings.isEmpty ||
        native.textEn.length < 40 ||
        native.textId.length < 40 ||
        native.availableLanguages.length < 3;
    if (!wantsLinkedData) return native;

    final alternatives = await _matanMembersFor(native.bookId, native.number);
    final linkedRows = <Hadith>[];
    for (final member in alternatives) {
      final book = '${member["book"] ?? ""}';
      final number = '${member["n"] ?? ""}';
      if (book.isEmpty || number.isEmpty) continue;
      if (book == native.bookId && number == native.number) continue;
      // fawaz_* datasets are the same collection in another edition: useful for
      // an edition lookup, never a metadata source for this row.
      if (book.startsWith("fawaz_")) continue;
      final row = await getHadith(book, number);
      if (row == null || row.bookId != book || row.number != number) continue;
      linkedRows.add(row);
    }

    var merged = _mergeLinkedCandidates(native, linkedRows);
    if (linkedRows.isEmpty) {
      merged = _mergeLinkedCandidates(native, await _crossLinkedCandidates(native));
    }

    // Language editions are indexed per book+number, so every source is read
    // from its own collection file, never from the native number.
    final languageTexts = <String, List<Map<String, String>>>{
      for (final entry in merged.otherTexts.entries)
        entry.key: List<Map<String, String>>.from(entry.value),
    };
    const codes = {
      "eng": "en",
      "fra": "fra",
      "tur": "tur",
      "ben": "ben",
      "urd": "urd",
      "rus": "rus",
      "tam": "tam",
    };
    for (final row in linkedRows) {
      for (final language in codes.keys) {
        final text = await _editionText(language, row.bookId, row.number);
        if (text.isEmpty) continue;
        final code = codes[language]!;
        final list = languageTexts[code] ?? const <Map<String, String>>[];
        if (!list.any((e) => e["text"] == text)) {
          languageTexts[code] = [
            ...list,
            {"source": language, "text": text},
          ];
        }
      }
    }
    final loadedEditions = languageTexts.keys.length > merged.availableLanguages.length;
    if (loadedEditions) merged = merged.copyWith(otherTexts: languageTexts);

    if (merged == native) return native;
    final note = loadedEditions
        ? "Missing fields and additional language editions were filled from cross-book members of the same Arabic matan cluster (matan-map-v5)."
        : "Missing fields were filled from cross-book members of the same Arabic matan cluster (matan-map-v5).";
    final noteId = loadedEditions
        ? "Data yang kosong dan edisi bahasa tambahan dilengkapi dari anggota lintas-kitab dalam klaster matan Arab yang sama (matan-map-v5)."
        : "Data yang kosong dilengkapi dari anggota lintas-kitab dalam klaster matan Arab yang sama (matan-map-v5).";
    return merged.copyWith(
      sourceNote: merged.sourceNote.isEmpty ? note : merged.sourceNote,
      sourceNoteId: merged.sourceNoteId.isEmpty ? noteId : merged.sourceNoteId,
    );
  }

  /// Members of the matan-map-v5 exact cluster that holds (bookId, number).
  Future<List<Map<String, dynamic>>> _matanMembersFor(
    String bookId,
    String number,
  ) async {
    final rows = await _matanMapRows();
    final row = rows.where((r) => '${r["k"] ?? ""}' == bookId).firstOrNull?["v"];
    if (row is! List) return const [];
    for (final entry in row) {
      if (entry is! Map) continue;
      if ('${entry["n"] ?? ""}' != number) continue;
      final members = entry["members"];
      if (members is! List) return const [];
      return members
          .whereType<Map>()
          .map((e) => e.cast<String, dynamic>())
          .toList();
    }
    return const [];
  }

  Future<List<Map<String, dynamic>>> _matanMapRows() async {
    const key = "matan_map_v5_exact";
    if (_crossLinkCache.containsKey(key)) return _crossLinkCache[key]!;
    final rows = await remote.fetchNdjson("links/$key.ndjson");
    _crossLinkCache[key] = Future.value(rows);
    return rows;
  }

  /// One translation row, one Range request, keyed by the owning book index.
  Future<String> _editionText(
    String language,
    String bookId,
    String number,
  ) async {
    try {
      final index = await remote.fetchNdjson(
        "editions/$language-${bookId}_index.ndjson",
      );
      final row = index.where((e) => '${e["n"] ?? ""}' == number).firstOrNull;
      if (row == null) return "";
      final start = (row["s"] as num?)?.toInt();
      final end = (row["e"] as num?)?.toInt();
      if (start == null || end == null || end < start) return "";
      final text = await remote.fetchRange(
        "editions/$language-$bookId.ndjson",
        start,
        end,
      );
      final edition = parseNdjson(text).whereType<Map>().firstOrNull;
      return edition == null ? "" : '${edition["t"] ?? ""}';
    } catch (_) {
      return "";
    }
  }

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
      final candidate = await getHadith(sourceBook, sourceNumber);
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

    for (final source in candidates) {
      final label = source.bookId == 'bukhari'
          ? 'Sahih al-Bukhari #${source.number}'
          : source.bookId == 'muslim'
              ? 'Sahih Muslim #${source.number}'
              : '${source.bookId} #${source.number}';
      if (textEn.isEmpty && source.textEn.isNotEmpty) {
        textEn = source.textEn;
        usedSources.add(label);
      }
      if (textId.isEmpty && source.textId.isNotEmpty) {
        textId = source.textId;
        usedSources.add(label);
      }
      for (final entry in source.otherTexts.entries) {
        final existing = otherTexts[entry.key] ?? <Map<String, String>>[];
        final known = existing.map((e) => e['text']).toSet();
        final additions = entry.value.where((e) => !known.contains(e['text'])).toList();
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
    return _completeFromLinkedSources(native);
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
    final completed = <Hadith>[];
    for (final h in nativeRows) {
      completed.add(await _completeFromLinkedSources(h));
    }
    return completed;
  }

  /// Sequential reading page for a whole book, used by "Read sequential".
  Future<List<Hadith>> page(String bookId, {int offset = 0, int limit = 10}) async {
    final idx = await index(bookId);
    if (idx.isEmpty) return const [];
    final slice = idx.skip(offset).take(limit).toList();
    final page = await _fetchEntries(bookId, slice);
    final completed = <Hadith>[];
    for (final h in page) {
      completed.add(await _completeFromLinkedSources(h));
    }
    return completed;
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
    final completed = <Hadith>[];
    for (final h in nativeRows) {
      completed.add(await _completeFromLinkedSources(h));
    }
    return completed;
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
    _rawis = rows.map(Rawi.fromJson).where((r) => r.nameEn.isNotEmpty).toList();
    _rawiById = {for (final r in _rawis!) r.id: r};
    onProgress?.call(1);
    return _rawis!;
  }

  Future<Rawi?> rawi(String id) async {
    if (_rawiById == null) await rawis();
    return _rawiById?[id];
  }

  Future<Map<String, Rawi>> rawisByIds(Iterable<String> ids) async {
    if (_rawiById == null) await rawis();
    return {for (final id in ids) if (_rawiById!.containsKey(id)) id: _rawiById![id]!};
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
