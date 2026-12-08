import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

import 'package:hadeeth_id_mobile/data/edition_options.dart';
import 'package:hadeeth_id_mobile/data/hadeeth_repository.dart';
import 'package:hadeeth_id_mobile/data/local_store.dart';
import 'package:hadeeth_id_mobile/data/r2_client.dart';

const bool kLive = bool.fromEnvironment('LIVE');

/// Two separate guarantees:
///   1. `api/<book>.ndjson` really IS lidwa-numbered, so the "LIDWA" label is
///      honest and the native text is the hadith the reader asked for.
///   2. Any translation that had to be fetched under a different edition number
///      carries that number, so the UI can say so.
///
///   flutter test --dart-define=LIVE=true test/edition_provenance_live_test.dart
void main() {
  HadeethRepository repo() => HadeethRepository(
        remote: R2Client(),
        local: LocalStore.at(Directory.systemTemp.createTempSync('hadeeth_prov_')),
      );

  test('api/bukhari.ndjson is lidwa-numbered: #8 is the sixty-branches text',
      () async {
    if (!kLive) return;
    final hadith = await repo().getHadith('bukhari', '8');
    expect(hadith, isNotNull);
    final text = hadith!.textId.toLowerCase();
    // Lidwa 8 = "Iman memiliki lebih dari enam puluh cabang" (Abu Huraira).
    expect(text.contains('enam puluh') || text.contains('cabang'), isTrue,
        reason: 'native row is NOT lidwa-numbered: $text');
    // The five-pillars hadith is Lidwa 7, not 8.
    expect(text.contains('islam dibangun'), isFalse,
        reason: 'native row is shifted by one: $text');
  }, timeout: const Timeout(Duration(minutes: 3)));

  test('a borrowed edition always carries its own edition and number', () async {
    if (!kLive) return;
    // Walk a few rows until one actually surfaces a linked edition.
    final r = repo();
    final surfaced = <String>[];
    for (final n in ['1', '2', '5', '36', '52', '97']) {
      final hadith = await r.getHadith('bukhari', n);
      if (hadith == null) continue;
      final options = editionOptions(hadith);
      for (final option in options) {
        // Provenance must never be blank for text that was fetched from an
        // edition file.
        expect(option.edition, isNotEmpty,
            reason: 'edition name missing for borrowed text at #$n');
        expect(option.number, isNotEmpty,
            reason: 'edition number missing for borrowed text at #$n');
        if (option.renumbered) {
          surfaced.add('#$n ${option.lang} ${option.edition} ${option.number} '
              '(row ${option.nativeNumber})');
        }
      }
    }
    // ignore: avoid_print
    print('renumbered links surfaced: ${surfaced.length}');
    for (final line in surfaced.take(8)) {
      // ignore: avoid_print
      print('  $line');
    }
  }, timeout: const Timeout(Duration(minutes: 4)));

  test('native text is never duplicated as a "linked" edition', () async {
    if (!kLive) return;
    final hadith = await repo().getHadith('bukhari', '8');
    final options = editionOptions(hadith!);
    final nativeId = hadith.textId.trim().toLowerCase();
    for (final option in options) {
      expect(option.text.trim().toLowerCase(), isNot(nativeId),
          reason: 'a linked option repeats the native text under another label');
    }
  }, timeout: const Timeout(Duration(minutes: 3)));
}
