import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

import 'package:hadeeth_id_mobile/data/hadeeth_repository.dart';
import 'package:hadeeth_id_mobile/data/local_store.dart';
import 'package:hadeeth_id_mobile/data/r2_client.dart';

const bool kLive = bool.fromEnvironment('LIVE');

/// Edition lookups must cost one fixed-width row, not a whole index download.
///
///   flutter test --dart-define=LIVE=true test/edition_range_live_test.dart
void main() {
  test('fetchEditionRow answers from a 23-byte row', () async {
    if (!kLive) return;
    final remote = R2Client();

    for (final number in ['1', '36', '7563']) {
      final row = await remote.fetchEditionRow('eng', 'bukhari', number);
      expect(row, isNotNull, reason: 'number $number missing');
      expect(row!['s'], isA<int>());
      expect(row['e'], isA<int>());
      expect((row['e'] as int) > (row['s'] as int), isTrue);
      // ignore: avoid_print
      print('eng-bukhari $number -> s=${row['s']} e=${row['e']}');
    }

    expect(await remote.fetchEditionRow('eng', 'bukhari', '999999'), isNull);
    expect(await remote.fetchEditionRow('xxx', 'nowhere', '1'), isNull);
  }, timeout: const Timeout(Duration(minutes: 3)));

  test('the row means the same thing as the old JSON index', () async {
    if (!kLive) return;
    final remote = R2Client();
    final legacy = await remote.fetchNdjson('editions/eng-bukhari_index.ndjson');
    final expected = legacy.firstWhere((e) => '${e["n"]}' == '36');
    final row = await remote.fetchEditionRow('eng', 'bukhari', '36');
    expect(row, isNotNull);
    expect(row!['s'], (expected['s'] as num).toInt());
    expect(row['e'], (expected['e'] as num).toInt());
  }, timeout: const Timeout(Duration(minutes: 3)));

  test('the detail page still resolves translations after the swap', () async {
    if (!kLive) return;
    final repo = HadeethRepository(
      remote: R2Client(),
      local: LocalStore.at(Directory.systemTemp.createTempSync('hadeeth_ed2_')),
    );
    final sw = Stopwatch()..start();
    final hadith = await repo.getHadith('bukhari', '36');
    sw.stop();
    // ignore: avoid_print
    print('bukhari 36 in ${sw.elapsedMilliseconds} ms, linked=${hadith?.otherTexts.length}');
    expect(hadith, isNotNull);
    expect(hadith!.otherTexts, isNotEmpty);
  }, timeout: const Timeout(Duration(minutes: 3)));
}
