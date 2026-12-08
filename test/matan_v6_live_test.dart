import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

import 'package:hadeeth_id_mobile/data/hadeeth_repository.dart';
import 'package:hadeeth_id_mobile/data/local_store.dart';
import 'package:hadeeth_id_mobile/data/r2_client.dart';

const bool kLive = bool.fromEnvironment('LIVE');

/// v6 map over the live CDN: indexed lookup, correct cross-book members.
///
///   flutter test --dart-define=LIVE=true test/matan_v6_live_test.dart
void main() {
  HadeethRepository repo() => HadeethRepository(
        remote: R2Client(),
        local: LocalStore.at(Directory.systemTemp.createTempSync('hadeeth_v6_')),
      );

  test('nawawi 1 resolves a v6 cluster with cross-book members', () async {
    if (!kLive) return;
    final h = await repo().getHadith('nawawi', '1');
    expect(h, isNotNull);
    // The map carried nawawi 1 -> bukhari/muslim/riyad members.
    final langs = h!.availableLanguages;
    // ignore: avoid_print
    print('nawawi 1 languages=$langs rawis=${h.rawis.length} grade=${h.grade}');
    expect(langs, isNotEmpty);
  }, timeout: const Timeout(Duration(minutes: 2)));

  test('v6 covers most of nawawi, not just a handful', () async {
    if (!kLive) return;
    final r = repo();
    var linked = 0;
    for (var n = 1; n <= 42; n++) {
      final h = await r.getHadith('nawawi', '$n');
      if (h == null) continue;
      if (h.rawis.isNotEmpty || h.gradings.isNotEmpty) linked++;
    }
    // ignore: avoid_print
    print('nawawi rows with borrowed sanad/grade: $linked of 42');
    expect(linked, greaterThanOrEqualTo(20),
        reason: 'v6 links 35/42; a much lower count means the map is not read');
  }, timeout: const Timeout(Duration(minutes: 5)));

  test('a bukhari row stays fast with the indexed map', () async {
    if (!kLive) return;
    final r = repo();
    final sw = Stopwatch()..start();
    final h = await r.getHadith('bukhari', '36');
    sw.stop();
    expect(h, isNotNull);
    // ignore: avoid_print
    print('bukhari 36 in ${sw.elapsedMilliseconds} ms, langs=${h!.availableLanguages}');
    expect(sw.elapsed, lessThan(const Duration(seconds: 20)));
  }, timeout: const Timeout(Duration(minutes: 2)));
}
