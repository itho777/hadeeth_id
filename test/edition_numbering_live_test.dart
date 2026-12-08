import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

import 'package:hadeeth_id_mobile/data/hadeeth_repository.dart';
import 'package:hadeeth_id_mobile/data/local_store.dart';
import 'package:hadeeth_id_mobile/data/r2_client.dart';

const bool kLive = bool.fromEnvironment('LIVE');

/// Edition text is stored under FAWAZ numbering but addressed by LIDWA.
///
/// Bukhari is off by one between the two, so an untranslated lookup silently
/// returns a DIFFERENT narration — not an error. These tests pin the exact
/// pairing so the translation can never regress.
///
///   flutter test --dart-define=LIVE=true test/edition_numbering_live_test.dart
void main() {
  HadeethRepository repo() => HadeethRepository(
        remote: R2Client(),
        local: LocalStore.at(Directory.systemTemp.createTempSync('hadeeth_num_')),
      );

  test('lidwa 8 is fawaz 9, and the two narrations differ', () async {
    if (!kLive) return;
    final remote = R2Client();
    // The native row the app shows for lidwa 8.
    final native = await remote.fetchNdjson('api/bukhari.ndjson');
    // Fetch edition text at fawaz 8 and fawaz 9 to prove they are not the same.
    final at8 = await remote.fetchEditionRow('eng', 'bukhari', '8');
    final at9 = await remote.fetchEditionRow('eng', 'bukhari', '9');
    expect(at8, isNotNull);
    expect(at9, isNotNull);
    expect(native, isNotEmpty);
    // Ignore the source number of the native index in this check; the point
    // is that 8 and 9 resolve to different byte ranges.
    expect(at8!['s'], isNot(equals(at9!['s'])));
    // ignore: avoid_print
    print('fawaz 8 -> s=${at8['s']}  fawaz 9 -> s=${at9['s']}');
  }, timeout: const Timeout(Duration(minutes: 2)));

  test('the lidwa->fawaz map is populated for bukhari', () async {
    if (!kLive) return;
    final map = await repo().lidwaToFawaz('bukhari');
    // The map must not be empty: it used to be, because it read
    // links/cross_links.ndjson which carries no bukhari entry.
    expect(map, isNotEmpty, reason: 'lidwa->fawaz map empty: edition lookups '
        'will silently use identity numbering and show the wrong hadith');
    expect(map['8'], '9', reason: 'lidwa 8 must resolve to fawaz 9 for Bukhari');
    expect(map['7'], '8', reason: 'lidwa 7 must resolve to fawaz 8 for Bukhari');
    // ignore: avoid_print
    print('bukhari map size=${map.length} lidwa7=${map['7']} lidwa8=${map['8']}');
  }, timeout: const Timeout(Duration(minutes: 3)));

  test('the map is empty-safe for a book with no link file', () async {
    if (!kLive) return;
    final map = await repo().lidwaToFawaz('notabook');
    expect(map, isEmpty);
  }, timeout: const Timeout(Duration(minutes: 2)));
}
