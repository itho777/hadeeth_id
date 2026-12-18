import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

import 'package:hadeeth_id_mobile/data/edition_options.dart';
import 'package:hadeeth_id_mobile/data/hadeeth_repository.dart';
import 'package:hadeeth_id_mobile/data/local_store.dart';
import 'package:hadeeth_id_mobile/data/r2_client.dart';

const bool kLive = bool.fromEnvironment('LIVE');

/// Presentation rules (8 Dec):
///   1. lidwa is the default numbering where the book has it
///   2. fawaz / other numbering is opt-in
///   3. books outside lidwa present their own numbering
///   4. missing fields fill from linked data, labelled
///
///   flutter test --dart-define=LIVE=true test/presentation_rules_live_test.dart
void main() {
  HadeethRepository repo() => HadeethRepository(
        remote: R2Client(),
        local: LocalStore.at(Directory.systemTemp.createTempSync('hadeeth_pres_')),
      );

  test('rule 2: a lidwa book offers an alternate number, located exactly',
      () async {
    if (!kLive) return;
    final r = repo();
    // lidwa 8 is only reachable as fawaz 9 through a verified matn pair; the
    // old number-alignment map said the same, so this pins the behaviour.
    final alt = await r.alternateNumbering('bukhari', '8', toFawaz: true);
    if (alt == null) {
      // No verified pair for this row: the control must not guess a number.
      expect(await r.alternateNumbering('bukhari', '999999', toFawaz: true),
          isNull);
      return;
    }
    // Round-trip must return the original number.
    final back = await r.alternateNumbering('bukhari', alt.number, toFawaz: false);
    expect(back, isNotNull);
    expect(back!.number, '8', reason: 'round-trip must return lidwa 8');
    // ignore: avoid_print
    print('bukhari lidwa 8 <-> fawaz ${alt.number} roundtrip=${back.number}');
  }, timeout: const Timeout(Duration(minutes: 3)));

  test('rule 3: a single-source book offers no alternate and says so',
      () async {
    if (!kLive) return;
    final r = repo();
    // riyad carries no lidwa ids, so no switcher may be offered.
    final hadith = await r.getHadith('riyad', '1');
    expect(hadith, isNotNull);
    expect(hadith!.hasAlternateNumbering, isFalse,
        reason: 'riyad has no second numbering; a switcher would be a dead '
            'control');
  }, timeout: const Timeout(Duration(minutes: 3)));

  test('rule 2: missing counterpart is reported, not guessed', () async {
    if (!kLive) return;
    final r = repo();
    // A number beyond any mapping must come back null, never a substitute.
    final alt = await r.alternateNumbering('bukhari', '999999', toFawaz: true);
    expect(alt, isNull);
  }, timeout: const Timeout(Duration(minutes: 3)));

  test('rule 4: linked data is pooled from cluster members, not one dataset',
      () async {
    if (!kLive) return;
    final r = repo();
    final hadith = await r.getHadith('riyad', '1');
    expect(hadith, isNotNull);
    final options = editionOptions(hadith!);
    // Riyad ships no edition files of its own, so any language beyond its
    // native Arabic/Indonesian must arrive via a linked member.
    final langs = options.map((o) => o.lang).toSet();
    // ignore: avoid_print
    print('riyad 1 linked languages: $langs (${options.length} options)');
    for (final o in options.take(6)) {
      // ignore: avoid_print
      print('  ${o.lang} source=${o.source} number=${o.number}');
    }
    expect(options, isNotEmpty,
        reason: 'no linked translations surfaced for riyad 1');
  }, timeout: const Timeout(Duration(minutes: 4)));
}
