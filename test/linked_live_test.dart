import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

import 'package:hadeeth_id_mobile/data/hadeeth_repository.dart';
import 'package:hadeeth_id_mobile/data/local_store.dart';
import 'package:hadeeth_id_mobile/data/r2_client.dart';

const bool kLive = bool.fromEnvironment('LIVE');

/// Regression coverage for the linked-data fixes, run against production CDN.
///
///   flutter test --dart-define=LIVE=true test/linked_live_test.dart
///
/// Complements test/linked_live_test.dart-style offline suites: this one exists
/// because the failures it guards were network-shaped (recursion, serial
/// awaits, missing edition rows) and never reproduced against fixtures.
void main() {
  HadeethRepository liveRepo() => HadeethRepository(
        remote: R2Client(),
        local: LocalStore.at(Directory.systemTemp.createTempSync('hadeeth_lk_')),
      );

  test('a bukhari row completes without hanging and without recursion', () async {
    if (!kLive) return;
    final repo = liveRepo();
    final sw = Stopwatch()..start();
    final h = await repo.getHadith('bukhari', '36');
    sw.stop();
    expect(h, isNotNull);
    expect(h!.textAr.trim(), isNotEmpty);
    // Recursion used to make this never return; 30s is a generous ceiling for a
    // handful of range reads on a warm CDN.
    expect(sw.elapsed, lessThan(const Duration(seconds: 30)),
        reason: 'detail row took ${sw.elapsed}');
  }, timeout: const Timeout(Duration(minutes: 2)));

  test('detail row surfaces more than the Indonesian and English tabs', () async {
    if (!kLive) return;
    final repo = liveRepo();
    final h = await repo.getHadith('bukhari', '36');
    expect(h, isNotNull);
    final langs = h!.availableLanguages;
    expect(langs.length, greaterThan(2),
        reason: 'editions not hydrated, got $langs');
    // Urdu/Bengali/Tamil/Russian/French/Turkish all exist for Bukhari on R2.
    expect(langs.any((l) => const ['urd', 'ben', 'tam', 'rus', 'fra', 'tur'].contains(l)),
        isTrue,
        reason: 'no non-tab language present: $langs');
  }, timeout: const Timeout(Duration(minutes: 3)));

  test('chapter list completes rows with sanad and grade', () async {
    if (!kLive) return;
    final repo = liveRepo();
    final chapters = await repo.chapters('bukhari');
    expect(chapters, isNotEmpty);
    final sw = Stopwatch()..start();
    final rows = await repo.chapterHadiths('bukhari', chapters.first);
    sw.stop();
    expect(rows, isNotEmpty);
    expect(sw.elapsed, lessThan(const Duration(seconds: 90)),
        reason: 'chapter took ${sw.elapsed}');
    final withSanad = rows.where((r) => r.rawis.isNotEmpty).length;
    final withGrade = rows.where((r) => r.grade.isNotEmpty).length;
    expect(withSanad, greaterThan(0), reason: 'no row gained a sanad');
    expect(withGrade, greaterThan(0), reason: 'no row gained a grade');
  }, timeout: const Timeout(Duration(minutes: 3)));
}
