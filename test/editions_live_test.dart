import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

import 'package:hadeeth_id_mobile/data/edition_options.dart';
import 'package:hadeeth_id_mobile/data/hadeeth_repository.dart';
import 'package:hadeeth_id_mobile/data/local_store.dart';
import 'package:hadeeth_id_mobile/data/r2_client.dart';

const bool kLive = bool.fromEnvironment('LIVE');

/// Confirms the detail page's own selector inputs are non-empty, i.e. that the
/// "Other editions" block and the language tabs actually have something to show.
///
///   flutter test --dart-define=LIVE=true test/editions_live_test.dart
void main() {
  test('detail selector inputs are populated for a bukhari row', () async {
    if (!kLive) return;
    final repo = HadeethRepository(
      remote: R2Client(),
      local: LocalStore.at(Directory.systemTemp.createTempSync('hadeeth_ed_')),
    );
    final h = await repo.getHadith('bukhari', '36');
    expect(h, isNotNull);

    // Language tabs: every language with a non-empty primary translation.
    final tabs = <String>[];
    for (final l in h!.availableLanguages) {
      final text = h.primaryTranslation(l);
      if (text != null && text.isNotEmpty) tabs.add(l);
    }
    // ignore: avoid_print
    print('tabs=$tabs');
    expect(tabs.length, greaterThan(2), reason: 'only $tabs');

    // "Other editions" block: editions that differ from the ID/EN tabs.
    final options = editionOptions(h);
    // ignore: avoid_print
    print('editionOptions=${options.map((o) => o.label).toList()}');
    expect(options, isNotEmpty, reason: 'Other editions block would be hidden');
  }, timeout: const Timeout(Duration(minutes: 3)));
}
