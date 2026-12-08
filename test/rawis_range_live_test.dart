import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

import 'package:hadeeth_id_mobile/data/hadeeth_repository.dart';
import 'package:hadeeth_id_mobile/data/local_store.dart';
import 'package:hadeeth_id_mobile/data/r2_client.dart';

const bool kLive = bool.fromEnvironment('LIVE');

/// Narrator lookup must come from byte ranges, not the 4.2 MB registry.
///
///   flutter test --dart-define=LIVE=true test/rawis_range_live_test.dart
void main() {
  HadeethRepository repo() => HadeethRepository(
        remote: R2Client(),
        local: LocalStore.at(Directory.systemTemp.createTempSync('hadeeth_rw_')),
      );

  test('rawi() resolves one narrator by range', () async {
    if (!kLive) return;
    final r = repo();
    final sw = Stopwatch()..start();
    final rawi = await r.rawi('19944');
    sw.stop();
    // ignore: avoid_print
    print('rawi 19944 in ${sw.elapsedMilliseconds} ms: ${rawi?.nameEn}');
    expect(rawi, isNotNull);
    expect(rawi!.id, '19944');
    expect(rawi.nameEn.trim(), isNotEmpty);
    // Whole-file load was ~800 ms and 4.2 MB; a range read is far cheaper.
    expect(sw.elapsed, lessThan(const Duration(seconds: 15)));
  }, timeout: const Timeout(Duration(minutes: 2)));

  test('rawisByIds resolves a whole sanad chain', () async {
    if (!kLive) return;
    final r = repo();
    final hadith = await r.getHadith('bukhari', '1');
    expect(hadith, isNotNull);
    final ids = hadith!.rawis.map((x) => x.id).toList();
    expect(ids, isNotEmpty);
    final sw = Stopwatch()..start();
    final map = await r.rawisByIds(ids);
    sw.stop();
    // ignore: avoid_print
    print('chain ids=${ids.length} resolved=${map.length} in ${sw.elapsedMilliseconds} ms');
    expect(map.length, greaterThan(0));
    for (final entry in map.entries) {
      expect(entry.value.id, entry.key);
      expect(entry.value.nameEn.trim(), isNotEmpty);
    }
  }, timeout: const Timeout(Duration(minutes: 3)));

  test('an unknown id returns nothing rather than failing', () async {
    if (!kLive) return;
    final map = await repo().rawisByIds(['__missing__']);
    expect(map, isEmpty);
  }, timeout: const Timeout(Duration(minutes: 2)));
}
