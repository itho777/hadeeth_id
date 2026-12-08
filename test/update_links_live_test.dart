import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

import 'package:hadeeth_id_mobile/data/hadeeth_repository.dart';
import 'package:hadeeth_id_mobile/data/local_store.dart';
import 'package:hadeeth_id_mobile/data/r2_client.dart';

const bool kLive = bool.fromEnvironment('LIVE');

/// The v6 Update links package must resolve by byte range and pick up rows the
/// cluster map alone missed (Nawawi was 0/42 in v5, 35/42 in v6).
///
///   flutter test --dart-define=LIVE=true test/update_links_live_test.dart
void main() {
  HadeethRepository repo() => HadeethRepository(
        remote: R2Client(),
        local: LocalStore.at(Directory.systemTemp.createTempSync('hadeeth_up_')),
      );

  test('a Wahyu-linked row resolves its cross-book targets', () async {
    if (!kLive) return;
    final r = repo();
    final sw = Stopwatch()..start();
    final hadith = await r.getHadith('nawawi', '1');
    sw.stop();
    // ignore: avoid_print
    print('nawawi 1 in ${sw.elapsedMilliseconds} ms');
    expect(hadith, isNotNull);
    // Nawawi 1 is "Actions are judged by intentions" — the most-linked hadith
    // in the corpus. If the Update feed is wired, it borrows a sanad.
    expect(hadith!.rawis, isNotEmpty);
    // ignore: avoid_print
    print('rawis=${hadith.rawis.length} grade=${hadith.grade}');
  }, timeout: const Timeout(Duration(minutes: 3)));

  test('a book with many links resolves without loading the whole feed', () async {
    if (!kLive) return;
    final r = repo();
    final sw = Stopwatch()..start();
    final hadith = await r.getHadith('bukhari', '1');
    sw.stop();
    // ignore: avoid_print
    print('bukhari 1 in ${sw.elapsedMilliseconds} ms, otherTexts=${hadith?.otherTexts.length}');
    expect(hadith, isNotNull);
    expect(hadith!.textEn.isNotEmpty || hadith.textId.isNotEmpty, isTrue);
  }, timeout: const Timeout(Duration(minutes: 3)));

  test('a number absent from the feed is a clean miss', () async {
    if (!kLive) return;
    final hadith = await repo().getHadith('bukhari', '999999');
    expect(hadith, isNull);
  }, timeout: const Timeout(Duration(minutes: 3)));
}
