import 'package:flutter_test/flutter_test.dart';
import 'package:hadeeth_id_mobile/data/edition_options.dart';
import 'package:hadeeth_id_mobile/models.dart';

void main() {
  test('transliteration marks do not defeat the duplicate check', () {
    // Real Bukhari #1 pair: the native English text uses ʿ (U+02BF, a
    // spacing modifier letter) where the edition file uses a plain apostrophe.
    const native = "Narrated ʿUmar bin Al-Khattab: I heard Allah's Messenger "
        "(ﷺ) saying, \"The reward of deeds depends upon the intentions\"";
    const linked = "Narrated 'Umar bin Al-Khattab: I heard Allah's Messenger "
        "(ﷺ) saying, \"The reward of deeds depends upon the intentions\"";
    expect(comparableEditionText(native), comparableEditionText(linked));
    // Punctuation-only differences too.
    expect(comparableEditionText('abc, def.'), comparableEditionText('abc def'));
  });

  test('a linked English text identical to the native one is dropped', () {
    final h = Hadith.fromJson({
      'book': 'bukhari',
      'hadith_number': '1',
      'text_ar': 'نص',
      'text_id': 'Terjemahan Indonesia',
      'text_en': "Narrated ʿUmar bin Al-Khattab: I heard Allah's Messenger saying",
      'translations': {
        'en': [
          {
            'source': 'fawaz',
            'text': "Narrated 'Umar bin Al-Khattab: I heard Allah's Messenger saying",
            'origin': 'linked',
            'via': 'bukhari:1',
          },
        ],
      },
    }, bookIdFallback: 'bukhari');
    expect(editionOptions(h), isEmpty);
  });
}
