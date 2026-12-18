import '../models.dart';

String normaliseEditionText(String s) =>
    s.replaceAll(RegExp(r'\s+'), ' ').trim().toLowerCase();

/// Display name for every language code the app can serve, keyed by the code
/// the edition files use (`urd`, `ben`, `tam`, ...) AND the ISO-2 form the API
/// sometimes carries (`ur`, `bn`, ...). One table, so a pill, a dropdown row
/// and a sources header never disagree about what a code means.
const Map<String, String> editionLanguageNames = {
  'ar': 'Arabic',
  'ara': 'Arabic',
  'id': 'Indonesia',
  'ind': 'Indonesia',
  'en': 'English',
  'eng': 'English',
  'ms': 'Melayu',
  'may': 'Melayu',
  'ur': 'Urdu',
  'urd': 'Urdu',
  'tr': 'Türkçe',
  'tur': 'Türkçe',
  'fr': 'Français',
  'fra': 'Français',
  'ru': 'Russian',
  'rus': 'Russian',
  'bn': 'Bengali',
  'ben': 'Bengali',
  'ta': 'Tamil',
  'tam': 'Tamil',
  'fa': 'Persian',
  'hi': 'Hindi',
  'ha': 'Hausa',
  'sw': 'Swahili',
  'pt': 'Português',
  'es': 'Español',
  'de': 'Deutsch',
  'zh': '中文',
  'ja': '日本語',
  'ko': '한국어',
};

/// Human name for a language code, falling back to the uppercased code so an
/// unknown language still renders identically everywhere (never blank, never
/// a raw lowercase code beside an uppercase one).
String editionLanguageName(String code) {
  final key = code.trim().toLowerCase();
  return editionLanguageNames[key] ?? key.toUpperCase();
}

/// One alternative edition offered by the selector on the hadith page.
class EditionOption {
  EditionOption({
    required this.lang,
    required this.source,
    required this.text,
    this.edition = '',
    this.number = '',
    this.nativeNumber = '',
  });

  final String lang;
  final String source;
  final String text;

  /// The dataset the text really came from (e.g. `fawazahmed0`). Empty for
  /// text that arrived inline with the native row.
  final String edition;

  /// The hadith number the text sits under in that edition, and the number of
  /// the row the reader opened. They can differ, and saying so is the point:
  /// edition files use FAWAZ numbering while the app addresses LIDWA numbering.
  final String number;
  final String nativeNumber;

  /// True when the translation had to be fetched under a different number than
  /// the one this page shows. The UI must say so — the texts are not guaranteed
  /// to be the same hadith when a mapping is wrong, and a silent swap shows
  /// the wrong narration.
  bool get renumbered => number.isNotEmpty &&
      nativeNumber.isNotEmpty &&
      number != nativeNumber;

  String get key => '$lang|$source|${text.length}:${text.hashCode}';

  /// Languages the page has no tab for sort first, so a Malay or Urdu edition
  /// surfaces above a second Indonesian source.
  int get rank => const {'id': 1, 'en': 2}[lang] ?? 0;

  String get label {
    final language = editionLanguageName(lang);
    return source.isEmpty ? language : '$language · ${source.toUpperCase()}';
  }
}

/// Editions that add something the page does not already show. Arabic is
/// skipped because the matn sits at the top of the card, and any text equal to
/// the ID/EN tab body is skipped because it would be a second copy of the same
/// words under a different label.
List<EditionOption> editionOptions(Hadith h) {
  final shown = <String>{normaliseEditionText(h.textId), normaliseEditionText(h.textEn)}..remove('');
  final seen = <String>{};
  final out = <EditionOption>[];
  h.otherTexts.forEach((langKey, list) {
    final lang = langKey.toLowerCase();
    if (lang == 'ar') return;
    for (final ed in list) {
      final text = (ed['text'] ?? '').trim();
      if (text.isEmpty) continue;
      final normalised = normaliseEditionText(text);
      if (shown.contains(normalised) || !seen.add('$lang|$normalised')) continue;
      out.add(EditionOption(
        lang: lang,
        source: (ed['source'] ?? '').trim(),
        text: text,
        edition: (ed['edition'] ?? '').trim(),
        number: (ed['number'] ?? '').trim(),
        nativeNumber: h.number,
      ));
    }
  });
  out.sort((a, b) {
    final byRank = a.rank.compareTo(b.rank);
    if (byRank != 0) return byRank;
    final byLang = a.lang.compareTo(b.lang);
    return byLang != 0 ? byLang : a.source.compareTo(b.source);
  });
  return out;
}
