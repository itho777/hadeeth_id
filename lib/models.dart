import 'dart:convert';

import 'package:flutter/material.dart';

/// Letters that carry no identity in an Arabic-derived name, so a monogram made
/// from the last word of "Sahih al-Bukhari" is a B and not an A.
const _nameNoise = {'al', 'el', 'as', 'ash', 'ad', 'ibn', 'bin', 'binti', 'bint', 'abu', 'abd', 'imam', 'the', 'of'};

/// The lidwa registry packs the Arabic spelling of a name into the same field
/// as its transliteration — 40% of `rawis.ndjson` rows look like
/// `"al-Muttalib bin 'Abdullah … المطلب بن عبد الله …"`. Rendered in the Latin
/// face those tail characters come out as tofu boxes, so the two scripts are
/// split once, at parse time, and each is drawn in its own font.
final RegExp _arabicRun = RegExp(r'[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]');

/// Latin part of a mixed registry string, whitespace collapsed.
String latinOf(String s) => s
    .replaceAll(_arabicRun, ' ')
    .replaceAll(RegExp(r'\s+'), ' ')
    .trim()
    // A transliteration that lost its Arabic trails separators — "(", "[",
    // a dangling " -" whose Arabic half was cut ("Abu Hurairah ( -"). Peel
    // them off repeatedly so "Abu Hurairah ( -" ends as "Abu Hurairah".
    .replaceAll(RegExp(r'[\s(\[\-/–—,;:]+$'), '')
    .trim();

/// Arabic part of a mixed registry string, Arabic characters only.
String arabicOf(String s) {
  final buffer = StringBuffer();
  var inRun = false;
  for (final rune in s.runes) {
    final char = String.fromCharCode(rune);
    final isArabic = _arabicRun.hasMatch(char) || (inRun && char == ' ');
    if (isArabic) {
      buffer.write(char);
      inRun = true;
    } else {
      inRun = false;
    }
  }
  return buffer.toString().replaceAll(RegExp(r'\s+'), ' ').trim();
}

String nameMonogram(String name, String fallbackId) {
  final parts = name.trim().split(RegExp(r'[\s\-–—]+')).where((s) => s.isNotEmpty).toList();
  for (final part in parts.reversed) {
    // Latin only: an Arabic token has no glyph in the display face and would
    // draw a box in the avatar instead of a letter.
    final token = part.replaceAll(RegExp(r'[^A-Za-z]'), '');
    if (token.length < 2) continue;
    if (_nameNoise.contains(token.toLowerCase())) continue;
    return token.substring(0, 1).toUpperCase();
  }
  final id = fallbackId.trim();
  return id.isEmpty ? '?' : id.substring(0, 1).toUpperCase();
}

int _asInt(dynamic v, [int fallback = 0]) {
  if (v == null) return fallback;
  if (v is int) return v;
  if (v is num) return v.toInt();
  final s = v.toString().trim();
  final m = RegExp(r'^\d+').firstMatch(s);
  return m == null ? fallback : int.tryParse(m.group(0)!) ?? fallback;
}

String _asString(dynamic v, [String fallback = '']) {
  if (v == null) return fallback;
  return v.toString();
}

/// The registry's ten classifications, keyed by `book_type_ar`. These are the
/// only categories the app offers anywhere — the Kutub filter, the admin
/// console's book list and the download screen all read this same map.
const Map<String, String> bookClassLatin = {
  'الصحيح': 'Sahih',
  'السنن': 'Sunan',
  'الجامع': "Jami'",
  'المسند': 'Musnad',
  'الموطأ': 'Muwatta',
  'المستدرك': 'Mustadrak',
  'المعجم': "Mu'jam",
  'أحكام': 'Ahkam',
  'جوامع الكلم': "Jawami' al-Kalim",
  'متنوع': 'Mutanawwi',
};

/// Filter order: the two Sahih collections, then the Sunan family, then the
/// rest, matching how the registry orders its own catalogue.
const List<String> bookClassOrder = [
  'الصحيح',
  'الجامع',
  'السنن',
  'المسند',
  'الموطأ',
  'المستدرك',
  'المعجم',
  'أحكام',
  'جوامع الكلم',
  'متنوع',
];

class Book {
  Book({
    required this.id,
    required this.titleAr,
    required this.titleEn,
    required this.titleId,
    required this.authorAr,
    required this.authorEn,
    required this.authorId,
    required this.deathYearAh,
    required this.totalHadiths,
    required this.totalChapters,
    required this.gradeSummary,
    required this.orderIndex,
    required this.bookTypeAr,
    required this.editions,
  });

  final String id;
  final String titleAr;
  final String titleEn;
  final String titleId;
  final String authorAr;
  final String authorEn;
  final String authorId;
  final int deathYearAh;
  final int totalHadiths;
  final int totalChapters;
  final String gradeSummary;
  final int orderIndex;
  final String bookTypeAr;
  final List<String> editions;

  String title(String lang) => lang == 'ar' ? titleAr : (lang == 'id' ? titleId : titleEn);
  String author(String lang) => lang == 'ar' ? authorAr : (lang == 'id' ? authorId : authorEn);

  bool get isCore => const {
        'bukhari', 'muslim', 'abudawud', 'tirmidhi', 'nasai',
        'ibnmajah', 'malik', 'darimi', 'ahmad',
      }.contains(id);

  bool get isSunan => bookClass == 'السنن';

  /// The registry's own classification. Bukhari and Muslim carry `الجامع`,
  /// not `الصحيح` — classification and authenticity are different axes, so this
  /// is deliberately not derived from `gradeSummary`.
  String get bookClass => bookTypeAr.isEmpty ? 'متنوع' : bookTypeAr;

  String classLabel(String lang) =>
      lang == 'ar' ? bookClass : (bookClassLatin[bookClass] ?? bookClass);

  /// Authenticity, not classification. The Hadith of the Day pool uses this.
  bool get isSahih => gradeSummary.contains('صحيح') && !gradeSummary.contains('Varies');

  String get monogram => nameMonogram(titleEn, id);

  factory Book.fromJson(Map<String, dynamic> j) => Book(
        id: _asString(j['id']),
        titleAr: _asString(j['title_ar']),
        titleEn: _asString(j['title_en'], _asString(j['id'])),
        titleId: _asString(j['title_id'], _asString(j['title_en'])),
        authorAr: _asString(j['author_ar']),
        authorEn: _asString(j['author_en']),
        authorId: _asString(j['author_id'], _asString(j['author_en'])),
        deathYearAh: _asInt(j['death_year_ah']),
        totalHadiths: _asInt(j['total_hadiths'], _asInt(j['hadiths_count'])),
        totalChapters: _asInt(j['total_chapters']),
        gradeSummary: _asString(j['grade_summary']),
        orderIndex: _asInt(j['order_index']),
        bookTypeAr: _asString(j['book_type_ar']),
        editions: (j['editions'] as List?)?.map((e) => e.toString()).toList() ?? const [],
      );
}

class Chapter {
  Chapter({
    required this.bookId,
    required this.id,
    required this.number,
    required this.titleId,
    required this.titleEn,
    required this.titleAr,
    required this.hadithStart,
    required this.hadithEnd,
    required this.hadithCount,
  });

  final String bookId;
  final String id;
  final int number;
  final String titleId;
  final String titleEn;
  final String titleAr;
  final int hadithStart;
  final int hadithEnd;
  final int hadithCount;

  String title(String lang) => lang == 'ar' ? titleAr : (lang == 'id' ? titleId : titleEn);

  factory Chapter.fromJson(Map<String, dynamic> j) => Chapter(
        bookId: _asString(j['book_id']),
        id: _asString(j['id']),
        number: _asInt(j['chapter_number']),
        titleId: _asString(j['title_id']),
        titleEn: _asString(j['title_en'], _asString(j['title_id'])),
        titleAr: _asString(j['title_ar']),
        hadithStart: _asInt(j['hadith_start']),
        hadithEnd: _asInt(j['hadith_end']),
        hadithCount: _asInt(j['hadith_count']),
      );
}

class RawiRef {
  RawiRef({required this.name, required this.id, this.rank = 0, this.tags = const []});

  final String name;
  final String id;
  final int rank;
  final List<String> tags;

  factory RawiRef.fromJson(Map<String, dynamic> j) {
    final raw = _asString(j['name'] ?? j['name_en']);
    final latin = latinOf(raw);
    return RawiRef(
      // Chain names are mixed-script in the registry; the Latin face can only
      // draw the transliteration.
      name: latin.isNotEmpty ? latin : raw,
      id: _asString(j['id']),
      rank: _asInt(j['rank']),
      tags: (j['tags'] as List?)?.map((e) => e.toString()).toList() ?? const [],
    );
  }
}

class Grading {
  Grading({required this.source, required this.sourceLabel, required this.by, required this.grade});

  final String source;
  final String sourceLabel;
  final String by;
  final String grade;

  factory Grading.fromJson(Map<String, dynamic> j) => Grading(
        source: _asString(j['src']),
        sourceLabel: _asString(j['src_label'], _asString(j['src'])),
        by: _asString(j['by']),
        grade: _asString(j['grade']),
      );
}

class Hadith {
  Hadith({
    required this.id,
    required this.bookId,
    required this.number,
    required this.lidwaIds,
    required this.textAr,
    required this.textId,
    required this.textEn,
    required this.rawis,
    required this.grade,
    required this.gradeId,
    required this.status,
    required this.elevation,
    required this.gradings,
    required this.chapterId,
    required this.otherTexts,
    this.syarah,
    this.sourceNote = '',
    this.sourceNoteId = '',
    this.nativeLanguages = const <String>{},
    this.textEnFrom = '',
    this.textIdFrom = '',
    this.nativeRawiCount = 0,
    this.nativeGradingCount = 0,
  });

  final String id;
  final String bookId;
  final String number;
  final List<String> lidwaIds;
  final String textAr;
  final String textId;
  final String textEn;
  final List<RawiRef> rawis;
  final String grade;
  final String gradeId;
  final String status;
  final String elevation;
  final List<Grading> gradings;
  final String chapterId;
  final Map<String, List<Map<String, String>>> otherTexts;
  final Syarah? syarah;

  /// Reader provenance note: identifies linked source datasets used to fill
  /// fields absent from this collection's native row.
  final String sourceNote;
  final String sourceNoteId;

  /// Languages, sanad entries and grading entries this row owned BEFORE linked
  /// completion. The detail page shows only native data in the pills and keeps
  /// borrowed material in the linked selector, so the two never blur together.
  final Set<String> nativeLanguages;

  /// Source label (e.g. `Sahih al-Bukhari #52`) when an empty native
  /// translation field was filled from a linked cluster member. Empty when the
  /// row owns its own translation. The page labels that one text as linked
  /// rather than presenting it as this row's native translation.
  final String textEnFrom;
  final String textIdFrom;
  final int nativeRawiCount;
  final int nativeGradingCount;

  bool isNativeLanguage(String code) =>
      nativeLanguages.isEmpty || nativeLanguages.contains(code);

  /// Sanad entries belonging to this row itself.
  List<RawiRef> get nativeRawis =>
      nativeRawiCount <= 0 || nativeRawiCount >= rawis.length
          ? rawis
          : rawis.take(nativeRawiCount).toList();

  /// Sanad entries that came from a linked cluster member.
  List<RawiRef> get linkedRawis =>
      nativeRawiCount <= 0 || nativeRawiCount >= rawis.length
          ? const <RawiRef>[]
          : rawis.skip(nativeRawiCount).toList();

  String get key => '$bookId:$number';

  /// This book has a second, complete numbering (fawaz) to switch to.
  ///
  /// Only books with a Lidwa build carry `lidwa_id`; the single-source books
  /// have empty lists, so a numbering switcher there would be dead control —
  /// the UI must not offer it where there is nothing to switch to.
  bool get hasAlternateNumbering =>
      lidwaIds.any((e) => e.trim().isNotEmpty);

  String translation(String lang) {
    if (lang == 'id') return textId.isNotEmpty ? textId : textEn;
    return textEn.isNotEmpty ? textEn : textId;
  }

  bool get hasArabic => textAr.trim().isNotEmpty;

  String get translationEnOrId => textEn.isNotEmpty ? textEn : textId;

  /// Get all translations for a specific language code
  List<Map<String, String>> translationsFor(String lang) => allTranslations[lang] ?? const [];

  /// Translations that belong to this row itself, excluding anything pooled
  /// in from a linked cluster member or an edition file (those carry
  /// `origin: linked`). The native sources card must use this: showing a
  /// linked translation beside a native one duplicates what the linked
  /// section below already presents, under a label that claims it is native.
  List<Map<String, String>> nativeTranslationsFor(String lang) =>
      translationsFor(lang).where((e) => (e['origin'] ?? '') != 'linked').toList();

  /// Translations that arrived from linked data, not from this row.
  List<Map<String, String>> linkedTranslationsFor(String lang) =>
      translationsFor(lang).where((e) => (e['origin'] ?? '') == 'linked').toList();

  /// All available translations keyed by language code (ar, id, en, urd, rus, fra, tur, ben, tam, etc.)
  /// Each language can have multiple sources (lidwa, fawazahmed, mjna, ab, etc.)
  Map<String, List<Map<String, String>>> get allTranslations => otherTexts;

  /// Get the primary translation for a language (first source)
  String? primaryTranslation(String lang) {
    final list = translationsFor(lang);
    if (list.isEmpty) return null;
    return list.first['text'];
  }

  /// Check if a language has any translations
  bool hasTranslation(String lang) => translationsFor(lang).isNotEmpty;

  /// Get all available language codes
  List<String> get availableLanguages => allTranslations.keys.toList()..sort();

  /// Expand the source's truncated display value "Isnad Dha" to its full
  /// conventional grade. Keep the matching exact so unrelated values are not
  /// rewritten; the source itself remains unchanged elsewhere.
  String get displayGrade =>
      grade.trim().toLowerCase() == 'isnad dha' ? 'Isnad Dha\'if' : grade;

  /// Grade tier used for the badge colour.
  String get tier {
    final g = '${grade.isNotEmpty ? grade : ''} ${gradeId.isNotEmpty ? gradeId : ''}'.toLowerCase();
    if (g.contains('shahih') || g.contains('sahih') || g.contains('صحيح')) return 'sahih';
    if (g.contains('hasan') || g.contains('حسن')) return 'hasan';
    if (g.contains('dha') || g.contains('daif') || g.contains('ضعيف')) return 'daif';
    return 'unknown';
  }

  factory Hadith.fromJson(Map<String, dynamic> j, {String? bookIdFallback}) {
    final other = <String, List<Map<String, String>>>{};
    final tr = j['translations'];
    if (tr is Map) {
      tr.forEach((lang, list) {
        if (list is List) {
          other[lang.toString()] = list
              .whereType<Map>()
              .map((e) {
                final row = <String, String>{
                  'source': _asString(e['source']),
                  'text': _asString(e['text']),
                };
                // Provenance decides whether a translation is native or was
                // pooled in from linked data; dropping it here would make the
                // native sources card claim a linked text as its own. The
                // measured confidence and score ride along for the same
                // reason: without them the UI cannot tell a review-tier link
                // from a high-match one.
                for (final k in const [
                  'origin',
                  'edition',
                  'number',
                  'via',
                  'confidence',
                  'score',
                ]) {
                  final v = _asString(e[k]);
                  if (v.isNotEmpty) row[k] = v;
                }
                return row;
              })
              .where((e) => (e['text'] ?? '').isNotEmpty)
              .toList();
        }
      });
    }
    final lidwa = j['lidwa_id'];
    final lidwaIds = lidwa is List ? lidwa.map((e) => e.toString()).toList() : (lidwa == null || lidwa.toString().isEmpty ? <String>[] : [lidwa.toString()]);

    return Hadith(
      id: _asString(j['id']),
      bookId: _asString(j['book'], bookIdFallback ?? ''),
      number: _asString(j['hadith_number'], _asString(j['id'])),
      lidwaIds: lidwaIds,
      textAr: _asString(j['text_ar'], _asString(j['text_ar_plain'])),
      textId: _asString(j['text_id']),
      textEn: _asString(j['text_en']),
      rawis: (j['rawis'] as List?)?.whereType<Map>().map((e) => RawiRef.fromJson(e.cast<String, dynamic>())).toList() ?? const [],
      grade: _asString(j['grade']),
      gradeId: _asString(j['grade_id'], _asString(j['grade'])),
      status: _asString(j['status']),
      elevation: _asString(j['elevation']),
      gradings: (j['gradings'] as List?)?.whereType<Map>().map((e) => Grading.fromJson(e.cast<String, dynamic>())).toList() ?? const [],
      chapterId: _asString(j['chapter_id']),
      otherTexts: other,
      sourceNote: _asString(j['source_note']),
      sourceNoteId: _asString(j['source_note_id']),
      syarah: j['syarah'] is Map
          ? Syarah.fromJson((j['syarah'] as Map).cast<String, dynamic>())
          : null,
      nativeLanguages: {
        if (_asString(j['text_id']).isNotEmpty) 'id',
        if (_asString(j['text_en']).isNotEmpty) 'en',
        if (_asString(j['text_ar']).isNotEmpty) 'ar',
        for (final entry in other.entries)
          if (entry.value.any((e) => (e['text'] ?? '').isNotEmpty)) entry.key,
      },
      nativeRawiCount:
          (j['rawis'] as List?)?.whereType<Map>().length ?? 0,
      nativeGradingCount:
          (j['gradings'] as List?)?.whereType<Map>().length ?? 0,
    );
  }

  Hadith copyWith({
    String? id,
    String? bookId,
    String? number,
    List<String>? lidwaIds,
    String? textAr,
    String? textId,
    String? textEn,
    List<RawiRef>? rawis,
    String? grade,
    String? gradeId,
    String? status,
    String? elevation,
    List<Grading>? gradings,
    String? chapterId,
    Map<String, List<Map<String, String>>>? otherTexts,
    Syarah? syarah,
    String? sourceNote,
    String? sourceNoteId,
    Set<String>? nativeLanguages,
    String? textEnFrom,
    String? textIdFrom,
    int? nativeRawiCount,
    int? nativeGradingCount,
  }) {
    return Hadith(
      id: id ?? this.id,
      bookId: bookId ?? this.bookId,
      number: number ?? this.number,
      lidwaIds: lidwaIds ?? this.lidwaIds,
      textAr: textAr ?? this.textAr,
      textId: textId ?? this.textId,
      textEn: textEn ?? this.textEn,
      rawis: rawis ?? this.rawis,
      grade: grade ?? this.grade,
      gradeId: gradeId ?? this.gradeId,
      status: status ?? this.status,
      elevation: elevation ?? this.elevation,
      gradings: gradings ?? this.gradings,
      chapterId: chapterId ?? this.chapterId,
      otherTexts: otherTexts ?? this.otherTexts,
      syarah: syarah ?? this.syarah,
      sourceNote: sourceNote ?? this.sourceNote,
      sourceNoteId: sourceNoteId ?? this.sourceNoteId,
      nativeLanguages: nativeLanguages ?? this.nativeLanguages,
      textEnFrom: textEnFrom ?? this.textEnFrom,
      textIdFrom: textIdFrom ?? this.textIdFrom,
      nativeRawiCount: nativeRawiCount ?? this.nativeRawiCount,
      nativeGradingCount: nativeGradingCount ?? this.nativeGradingCount,
    );
  }
}

class Rawi {
  Rawi({
    required this.id,
    required this.nameAr,
    required this.nameEn,
    required this.nameId,
    required this.kunyah,
    required this.residence,
    required this.deathAh,
    required this.role,
    required this.roleId,
    required this.grade,
    required this.counts,
    this.bookCounts,
  });

  /// Per-book narration split, in `Rawi.bookIds` order. Null when the registry
  /// ships none for this narrator (the page prints a dash, never a zero).
  final List<int>? bookCounts;

  /// The nine collections `book_counts` keys, in the order the page renders.
  static const bookIds = ['bukhari', 'muslim', 'abudaud', 'tirmidzi', 'nasai',
      'ibnumajah', 'ahmad', 'malik', 'darimi'];

  /// The same list as a display label, for the page.
  static const bookLabels = {
    'bukhari': 'Bukhari',
    'muslim': 'Muslim',
    'abudaud': 'Abu Dawud',
    'tirmidzi': 'Tirmidhi',
    'nasai': 'Nasai',
    'ibnumajah': 'Ibn Majah',
    'ahmad': 'Ahmad',
    'malik': 'Malik',
    'darimi': 'Darimi',
  };

  final String id;
  final String nameAr;
  final String nameEn;
  final String nameId;
  final String kunyah;
  final String residence;
  final String deathAh;
  final String role;
  final String roleId;
  final String grade;
  final int counts;

  String name(String lang) => lang == 'ar' ? nameAr : (lang == 'id' ? nameId : nameEn);

  /// Narrator level (tabaqah). The lidwa registry stores it in `grade`
  /// ("Follower(Tabi') [4th generation]"); a few records carry a `role` label.
  String get level => role.isNotEmpty ? role : grade;

  /// `level` with the registry's own "Level:" prefix dropped, for the rows that
  /// already print a LEVEL label of their own.
  String get levelText => level.replaceFirst(RegExp(r'^level\s*:\s*', caseSensitive: false), '');

  /// Death year with a single Hijri marker, whichever way the registry wrote it.
  String get deathYear => deathAh.isEmpty ? '' : (deathAh.toUpperCase().endsWith('H') ? deathAh : '$deathAh H');

  String get initial => nameMonogram(nameEn, id);

  factory Rawi.fromJson(Map<String, dynamic> j) {
    final rawEn = _asString(j['en']);
    final rawAr = _asString(j['ar']);
    final rawId = _asString(j['id']);
    // Registry fields are mixed-script; keep the Latin spelling in the Latin
    // fields and the Arabic spelling in `nameAr`.
    final latinEn = latinOf(rawEn);
    final latinAr = latinOf(rawAr);
    final arabicAr = arabicOf(rawAr).isNotEmpty ? arabicOf(rawAr) : arabicOf(rawEn);
    return Rawi(
      id: _asString(j['rawi_id'] ?? j['id']),
      nameAr: arabicAr,
      nameEn: latinEn.isNotEmpty ? latinEn : latinAr,
      nameId: latinOf(rawId).isNotEmpty ? latinOf(rawId) : (latinEn.isNotEmpty ? latinEn : latinAr),
      kunyah: _asString(j['kunyah']),
      residence: _asString(j['residence']),
      deathAh: _asString(j['death_ah']),
      role: _asString(j['role']),
      roleId: _asString(j['roleId'], _asString(j['role'])),
      grade: _asString(j['grade']),
      counts: _asInt(j['counts']),
    );
  }

  /// Copy with the per-book split attached (the roster row itself carries only
  /// the total; the split comes from the bundled profile export).
  Rawi withBookCounts(List<int>? books) => books == null
      ? this
      : Rawi(
          id: id,
          nameAr: nameAr,
          nameEn: nameEn,
          nameId: nameId,
          kunyah: kunyah,
          residence: residence,
          deathAh: deathAh,
          role: role,
          roleId: roleId,
          grade: grade,
          counts: counts,
          bookCounts: books,
        );
}

/// Folding used to match a query against narrator names: lower-case, Arabic
/// diacritics dropped, alif/ya/ta-marbuta folded, everything else to a space.
/// The web edition's `matchRawisToQuery` folds the same way, so the same query
/// names the same person on both surfaces.
String foldForMatch(String s) {
  var t = s.toLowerCase();
  t = t.replaceAll(RegExp(r'[ؐ-ًؚ-ٰٟۖ-ۭـ]'), '');
  t = t.replaceAll(RegExp(r'[أإآٱ]'), 'ا');
  t = t.replaceAll('ى', 'ي').replaceAll('ة', 'ه');
  t = t.replaceAll(RegExp(r'[^a-z0-9؀-ۿ]+'), ' ');
  return t.replaceAll(RegExp(r'\s+'), ' ').trim();
}

/// Narrators whose name carries every token of the query, exact-name hits
/// first. A lone name particle ("Abu", "bin") is not a person, so a
/// one-token query has to be at least four letters and not a particle.
List<Rawi> matchRawisToQuery(Iterable<Rawi> rawis, String query, {int maxCards = 3}) {
  final tokens = foldForMatch(query).split(' ').where((t) => t.length >= 2).toList();
  if (tokens.isEmpty) return const [];
  const particles = {'abu', 'abi', 'abd', 'bin', 'ibn', 'bint', 'binti', 'al', 'el', 'dari', 'the', 'and'};
  if (tokens.length == 1 && (particles.contains(tokens[0]) || tokens[0].length < 4)) return const [];
  final cards = <(Rawi, bool)>[];
  for (final r in rawis) {
    final hay = foldForMatch('${r.nameEn} ${r.nameAr} ${r.nameId} ${r.kunyah}');
    if (hay.isEmpty) continue;
    if (!tokens.every(hay.contains)) continue;
    final words = hay.split(' ');
    cards.add((r, tokens.every(words.contains)));
  }
  cards.sort((a, b) {
    final exact = (b.$2 ? 1 : 0).compareTo(a.$2 ? 1 : 0);
    if (exact != 0) return exact;
    // Same person under two registry rows: keep the roster's count-first order
    // so the 8,743-narration card leads the 299 curated one.
    final count = b.$1.counts.compareTo(a.$1.counts);
    if (count != 0) return count;
    return a.$1.id.compareTo(b.$1.id);
  });
  return cards.take(maxCards).map((e) => e.$1).toList();
}

class Topic {
  Topic({required this.id, required this.nameEn, required this.nameId, required this.count});

  final int id;
  final String nameEn;
  final String nameId;
  final int count;

  String name(String lang) => lang == 'id' ? nameId : nameEn;

  /// Arabic label for the fourteen lidwa top-level topics.
  static const arabic = <int, String>{
    1: 'الإيمان',
    2: 'العلم',
    3: 'الأمم السابقة',
    4: 'السيرة النبوية',
    5: 'القرآن',
    6: 'الأخلاق والآداب',
    7: 'العبادات',
    8: 'الطعام والشراب',
    9: 'اللباس والزينة',
    10: 'الأحوال الشخصية',
    11: 'المعاملات',
    12: 'الأقضية والأحكام',
    13: 'الجرائم والحدود',
    14: 'الجهاد',
  };

  String get nameAr => arabic[id] ?? '';

  IconData get icon => switch (id) {
        1 => Icons.shield_outlined,
        2 => Icons.school_outlined,
        3 => Icons.public_outlined,
        4 => Icons.menu_book_outlined,
        5 => Icons.auto_stories_outlined,
        6 => Icons.favorite_border,
        7 => Icons.mosque_outlined,
        8 => Icons.restaurant_outlined,
        9 => Icons.checkroom_outlined,
        10 => Icons.person_outline,
        11 => Icons.storefront_outlined,
        12 => Icons.gavel_outlined,
        13 => Icons.report_gmailerrorred_outlined,
        _ => Icons.military_tech_outlined,
      };

  factory Topic.fromJson(Map<String, dynamic> j) => Topic(
        id: _asInt(j['id']),
        nameEn: _asString(j['name_en']),
        nameId: _asString(j['name_id'], _asString(j['name_en'])),
        count: _asInt(j['hadith_count']),
      );
}

class TopicEntry {
  TopicEntry({required this.topicId, required this.bookId, required this.numbers});

  final int topicId;
  final String bookId;
  final List<String> numbers;

  factory TopicEntry.fromJson(Map<String, dynamic> j) => TopicEntry(
        topicId: _asInt(j['t']),
        bookId: _asString(j['b']),
        numbers: (j['n'] as List?)?.map((e) => e.toString()).toList() ?? const [],
      );
}

/// Syarah/Commentary for a hadith
class Syarah {
  Syarah({
    required this.bookId,
    required this.anchorId,
    required this.source,
    required this.hadithAr,
    required this.rawi,
    required this.muhaddith,
    required this.masdar,
    required this.grade,
    required this.takhrij,
    required this.syarahAr,
  });

  final String bookId;
  final String anchorId;
  final String source;
  final String hadithAr;
  final String rawi;
  final String muhaddith;
  final String masdar;
  final String grade;
  final String takhrij;
  final String syarahAr;

  factory Syarah.fromJson(Map<String, dynamic> j) => Syarah(
        bookId: _asString(j['book_id']),
        anchorId: _asString(j['anchor_id']),
        source: _asString(j['source_name_en'], _asString(j['source_name_id'], _asString(j['source_key']))),
        hadithAr: _asString(j['hadith_ar']),
        rawi: _asString(j['rawi']),
        muhaddith: _asString(j['muhaddith']),
        masdar: _asString(j['masdar']),
        grade: _asString(j['grade']),
        takhrij: _asString(j['takhrij']),
        syarahAr: _asString(j['explanation_ar'], _asString(j['syarah_ar'])),
      );
}

class SearchHit {
  SearchHit({
    required this.id,
    required this.bookId,
    required this.bookName,
    required this.number,
    required this.arabic,
    required this.translation,
    required this.english,
    required this.grade,
    required this.source,
  });

  final String id;
  final String bookId;
  final String bookName;
  final String number;
  final String arabic;
  final String translation;
  final String english;
  final String grade;
  final String source;

  factory SearchHit.fromMeili(Map<String, dynamic> j) => SearchHit(
        id: _asString(j['id']),
        bookId: _asString(j['collection']),
        bookName: _asString(j['book_title_en'], _asString(j['book_title_id'], _asString(j['collection']))),
        number: _asString(j['hadith_number']),
        arabic: _asString(j['text_ar']),
        translation: _asString(j['text_id'], _asString(j['text_en'])),
        english: _asString(j['text_en']),
        grade: _asString(j['grade']),
        source: _asString(j['source_label']),
      );
}

class MeiliPage {
  MeiliPage({required this.hits, required this.total});

  final List<SearchHit> hits;

  /// Real match count reported by the index (`estimatedTotalHits`), not the
  /// page length.
  final int total;
}

class SearchResultSet {
  SearchResultSet({
    required this.hits,
    required this.method,
    required this.engine,
    required this.fellBack,
    this.notice = '',
    this.total,
    this.offset = 0,
  });

  final List<SearchHit> hits;
  final String method;
  final String engine;
  final bool fellBack;

  /// Why a tier stopped — e.g. `no lexical candidates` when the keyword index
  /// matched nothing. Surfaced in the empty state so a zero is explained.
  final String notice;

  /// Real total from the index when it reports one; null for tiers that do not.
  final int? total;

  /// Offset of this page, for "load more".
  final int offset;

  bool get hasMore => total != null && hits.isNotEmpty && offset + hits.length < total!;
}

class Bookmark {
  Bookmark({
    required this.bookId,
    required this.bookTitle,
    required this.number,
    required this.arabic,
    required this.translation,
    required this.grade,
    required this.note,
    required this.collection,
    required this.savedAt,
  });

  final String bookId;
  final String bookTitle;
  final String number;
  final String arabic;
  final String translation;
  final String grade;
  String note;
  String collection;
  final DateTime savedAt;

  String get key => '$bookId:$number';

  Map<String, dynamic> toJson() => {
        'book_id': bookId,
        'book_title': bookTitle,
        'number': number,
        'arabic': arabic,
        'translation': translation,
        'grade': grade,
        'note': note,
        'collection': collection,
        'saved_at': savedAt.toIso8601String(),
      };

  factory Bookmark.fromJson(Map<String, dynamic> j) => Bookmark(
        bookId: _asString(j['book_id']),
        bookTitle: _asString(j['book_title']),
        number: _asString(j['number']),
        arabic: _asString(j['arabic']),
        translation: _asString(j['translation']),
        grade: _asString(j['grade']),
        note: _asString(j['note']),
        collection: _asString(j['collection'], 'Unsorted'),
        savedAt: DateTime.tryParse(_asString(j['saved_at'])) ?? DateTime.now(),
      );
}

class LastRead {
  LastRead({required this.bookId, required this.bookTitle, required this.number, required this.chapter, required this.at});

  final String bookId;
  final String bookTitle;
  final String number;
  final String chapter;
  final DateTime at;

  Map<String, dynamic> toJson() => {
        'book_id': bookId,
        'book_title': bookTitle,
        'number': number,
        'chapter': chapter,
        'at': at.toIso8601String(),
      };

  factory LastRead.fromJson(Map<String, dynamic> j) => LastRead(
        bookId: _asString(j['book_id']),
        bookTitle: _asString(j['book_title']),
        number: _asString(j['number']),
        chapter: _asString(j['chapter']),
        at: DateTime.tryParse(_asString(j['at'])) ?? DateTime.now(),
      );
}

class DownloadInfo {
  DownloadInfo({required this.bookId, required this.title, required this.bytes, required this.at});

  final String bookId;
  final String title;
  final int bytes;
  final DateTime at;

  Map<String, dynamic> toJson() => {'book_id': bookId, 'title': title, 'bytes': bytes, 'at': at.toIso8601String()};

  factory DownloadInfo.fromJson(Map<String, dynamic> j) => DownloadInfo(
        bookId: _asString(j['book_id']),
        title: _asString(j['title']),
        bytes: _asInt(j['bytes']),
        at: DateTime.tryParse(_asString(j['at'])) ?? DateTime.now(),
      );
}

class ChatMessage {
  ChatMessage({required this.role, required this.text, required this.at});

  final String role; // user | assistant
  final String text;
  final DateTime at;

  Map<String, dynamic> toJson() => {'role': role, 'text': text, 'at': at.toIso8601String()};

  factory ChatMessage.fromJson(Map<String, dynamic> j) => ChatMessage(
        role: _asString(j['role'], 'assistant'),
        text: _asString(j['text']),
        at: DateTime.tryParse(_asString(j['at'])) ?? DateTime.now(),
      );
}

List<dynamic> parseNdjson(String text) {
  final out = <dynamic>[];
  for (final line in const LineSplitter().convert(text)) {
    final t = line.trim();
    if (t.isEmpty) continue;
    try {
      out.add(jsonDecode(t));
    } catch (_) {
      // A byte-range slice can clip the first or last line; skip fragments.
    }
  }
  return out;
}
