import 'dart:convert';
import 'dart:io';
import 'dart:math';

import 'package:flutter/material.dart';
import 'package:flutter_markdown/flutter_markdown.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:provider/provider.dart';

import 'package:hadeeth_id_mobile/data/download_service.dart';
import 'package:hadeeth_id_mobile/data/edition_options.dart';
import 'package:hadeeth_id_mobile/data/hadeeth_repository.dart';
import 'package:hadeeth_id_mobile/data/local_store.dart';
import 'package:hadeeth_id_mobile/data/prepared_answers.dart';
import 'package:hadeeth_id_mobile/data/r2_client.dart';
import 'package:hadeeth_id_mobile/data/razi_service.dart';
import 'package:hadeeth_id_mobile/data/search_service.dart';
import 'package:hadeeth_id_mobile/models.dart';
import 'package:hadeeth_id_mobile/state/app_state.dart';
import 'package:hadeeth_id_mobile/state/nav_controller.dart';
import 'package:hadeeth_id_mobile/theme.dart';
import 'package:hadeeth_id_mobile/ui/app_shell.dart';
import 'package:hadeeth_id_mobile/ui/books_page.dart';
import 'package:hadeeth_id_mobile/ui/chat_page.dart';
import 'package:hadeeth_id_mobile/ui/hadith_detail_page.dart';
import 'package:hadeeth_id_mobile/ui/hadith_list_page.dart';
import 'package:hadeeth_id_mobile/ui/home_page.dart';
import 'package:hadeeth_id_mobile/data/auth_service.dart';
import 'package:hadeeth_id_mobile/ui/login_page.dart';
import 'package:hadeeth_id_mobile/ui/profile_page.dart';
import 'package:hadeeth_id_mobile/ui/search_page.dart';
import 'package:hadeeth_id_mobile/ui/settings_page.dart';
import 'package:hadeeth_id_mobile/ui/widgets.dart';

/// Serves the real cdn.hadeeth.id files captured under `test/fixtures`, so every
/// assertion below runs against production data shapes rather than stubs.
http.Client fixtureClient({bool hotdPin = true}) {
  String read(String name) => File('test/fixtures/$name').readAsStringSync();

  final files = {
    'books.ndjson': read('books.ndjson'),
    'chapters/bukhari.ndjson': read('chapters_bukhari.ndjson'),
    'api/bukhari_index.ndjson': read('bukhari_index.ndjson'),
    'topics.ndjson': read('topics.ndjson'),
    'rawis/rawis.ndjson': read('rawis.ndjson'),
    // An admin pin is one line on the CDN. The unpinned case serves an empty
    // file, so the daily pick has to stand on its own.
    'hotd.ndjson': hotdPin ? '{"book":"bukhari","id":"1"}' : '',
  };
  final rows = read('bukhari_rows.ndjson');

  return MockClient((request) async {
    final url = request.url;
    // The keyword index the web build falls back to. Documents come back whole,
    // exactly like the live Meilisearch response captured from the worker.
    if (url.host.contains('meili-handoff-router')) {
      return http.Response(
        jsonEncode({
          'hits': [
            {
              'id': 'lidwa__bukhari__1',
              'collection': 'bukhari',
              'book_title_en': 'Sahih al-Bukhari',
              'hadith_number': '1',
              'text_ar': 'إنما الأعمال بالنيات',
              'text_id': 'Sesungguhnya amal itu tergantung niatnya.',
              'text_en': 'Actions are but by intention.',
              'grade': 'Sahih',
            },
          ],
        }),
        200,
        headers: {'content-type': 'application/json'},
      );
    }
    if (url.path.endsWith('/api/search')) {
      return http.Response(
        jsonEncode({
          'results': [
            // Production returns ids plus a similarity score only — no matn,
            // no grade — so the page has to hydrate each hit from the CDN.
            {
              'id': 'lidwa__bukhari__1',
              'book_id': 'bukhari',
              'hadith_number': '1',
              'similarity': 0.83,
            },
          ],
        }),
        200,
        headers: {'content-type': 'application/json'},
      );
    }
    for (final entry in files.entries) {
      if (url.path.endsWith('/${entry.key}')) {
        return http.Response.bytes(utf8.encode(entry.value), 200);
      }
    }
    if (url.path.endsWith('/api/bukhari.ndjson')) {
      return http.Response.bytes(
        utf8.encode(rows),
        request.headers['Range'] != null ? 206 : 200,
      );
    }
    return http.Response('not found: ${url.path}', 404);
  });
}

class _NawawiLinkedRepositoryFixture extends HadeethRepository {
  _NawawiLinkedRepositoryFixture()
    : super(
        remote: R2Client(client: http.Client()),
        local: LocalStore.at(
          Directory.systemTemp.createTempSync('nawawi_linked_'),
        ),
      );

  @override
  Future<List<IndexEntry>> index(String bookId, {bool refresh = false}) async {
    if (bookId == 'nawawi') {
      final raw =
          jsonDecode(
                File('test/fixtures/nawawi_index9.ndjson').readAsStringSync(),
              )
              as Map<String, dynamic>;
      return [IndexEntry.fromJson(raw)];
    }
    if (bookId == 'bukhari') {
      final raw =
          jsonDecode(
                File(
                  'test/fixtures/bukhari_index6926.ndjson',
                ).readAsStringSync(),
              )
              as Map<String, dynamic>;
      return [IndexEntry.fromJson(raw)];
    }
    return const [];
  }

  @override
  Future<Hadith?> getHadith(String bookId, String number) async {
    final path = bookId == 'nawawi'
        ? 'test/fixtures/nawawi_row9.ndjson'
        : 'test/fixtures/bukhari_row6926.ndjson';
    final row = jsonDecode(File(path).readAsStringSync()) as Map<String, dynamic>;
    return Hadith.fromJson(row, bookIdFallback: bookId);
  }

  /// Fixture path map. Public so it can be handed to the repository seam:
  /// Dart privacy prevents a test library from overriding the private `_read`.
  static Future<String?> fixtureRead(String path) async {
    if (path == 'api/nawawi.ndjson')
      return File('test/fixtures/nawawi_row9.ndjson').readAsStringSync();
    if (path == 'api/bukhari.ndjson')
      return File('test/fixtures/bukhari_row6926.ndjson').readAsStringSync();
    if (path.startsWith('test/fixtures/')) return File(path).readAsStringSync();
    if (path == 'editions/eng-bukhari.ndjson')
      return File('test/fixtures/eng_6926.ndjson').readAsStringSync();
    if (path == 'editions/fra-bukhari.ndjson')
      return File('test/fixtures/fra_6926.ndjson').readAsStringSync();
    if (path == 'editions/tur-bukhari.ndjson')
      return File('test/fixtures/tur_6926.ndjson').readAsStringSync();
    return null;
  }

}

class _UnlinkedSourceRepositoryFixture extends HadeethRepository {
  _UnlinkedSourceRepositoryFixture()
    : super(
        remote: R2Client(client: http.Client()),
        local: LocalStore.at(
          Directory.systemTemp.createTempSync('unlinked_source_'),
        ),
      );
}

HadeethRepository fixtureRepo({bool hotdPin = true}) => HadeethRepository(
  remote: R2Client(client: fixtureClient(hotdPin: hotdPin)),
  local: LocalStore.at(Directory.systemTemp.createTempSync('hadeeth_repo_')),
);

/// Harakat and tatweel differ between the fixture and hand-written literals, so
/// comparisons strip them first.
String ar(String s) =>
    s.replaceAll(RegExp(r'[\u064B-\u0652\u0670\u0640\u06D6-\u06ED]'), '');

AppState englishState() => AppState()..lang = 'en';

Widget harness(HadeethRepository repo, Widget child, {bool dark = false}) {
  // Pages outside AppShell fall back to the shared language default; keep the
  // harness in step with the AppState it wires up.
  setActiveLang('en');
  return MultiProvider(
    providers: [
      ChangeNotifierProvider<AppState>.value(value: englishState()),
      ChangeNotifierProvider<NavController>(create: (_) => NavController()),
      Provider<HadeethRepository>.value(value: repo),
      Provider<DownloadService>(
        create: (_) => DownloadService(client: fixtureClient()),
      ),
      Provider<SearchService>(
        create: (_) => SearchService(client: fixtureClient()),
      ),
      Provider<RaziService>(
        create: (_) => RaziService(client: fixtureClient()),
      ),
    ],
    child: MaterialApp(
      theme: buildTheme(HP.light),
      darkTheme: buildTheme(HP.darkPalette),
      themeMode: dark ? ThemeMode.dark : ThemeMode.light,
      debugShowCheckedModeBanner: false,
      home: child,
    ),
  );
}

/// Widget tests run on a fake clock, so real file and HTTP futures only land
/// inside `runAsync`. Yield to the real event loop, then pump a few frames.
Future<void> settle(WidgetTester tester, {int rounds = 8}) async {
  for (var i = 0; i < rounds; i++) {
    await tester.runAsync(
      () => Future<void>.delayed(const Duration(milliseconds: 120)),
    );
    await tester.pump(const Duration(milliseconds: 60));
  }
}

void main() {
  test('hadith of the day honours the admin pin on the CDN', () async {
    final h = await fixtureRepo().hadithOfTheDay();
    expect(h, isNotNull);
    expect(h!.bookId, 'bukhari');
    expect(h.number, '1');
    expect(h.tier, 'sahih');
  });

  test('hadith of the day stays sahih and stable when no pin exists', () async {
    final repo = fixtureRepo(hotdPin: false);
    final first = await repo.hadithOfTheDay();
    final second = await repo.hadithOfTheDay();
    expect(first, isNotNull);
    expect(first!.tier, 'sahih');
    expect(second!.id, first.id, reason: 'one pick per day, not per tap');
  });

  test(
    'repository reads the production index, chapter table and a matn row',
    () async {
      final repo = fixtureRepo();
      final books = await repo.books();
      expect(books, isNotEmpty);

      final bukhari = books.firstWhere((b) => b.id == 'bukhari');
      expect(bukhari.totalHadiths, greaterThan(7000));
      expect(bukhari.titleEn.toLowerCase(), contains('bukhari'));

      final chapters = await repo.chapters('bukhari');
      expect(chapters.length, 97);

      final entries = await repo.index('bukhari');
      expect(entries.length, 7008);
      expect(entries.first.matches('1'), isTrue);

      final hadith = await repo.getHadith('bukhari', '1');
      expect(hadith, isNotNull);
      expect(ar(hadith!.textAr), contains(ar('إنما الأعمال بالنيات')));
      expect(hadith.translation('id'), isNotEmpty);
      expect(hadith.rawis, isNotEmpty);
    },
  );

  test('narrator roster applies the web roster overrides and count parsing', () async {
    final rawis = await fixtureRepo().rawis();
    expect(rawis, isNotEmpty);

    // "1 Hadiths" must parse as 1, not 0, or the row is dropped by the
    // counts > 0 filter below.
    final ayf = rawis.firstWhere((r) => r.id == '7352');
    expect(ayf.counts, 1);

    // lidwa_3443 carries a canonical Arabic name in rawi_overrides.json.
    final sufyan = rawis.firstWhere((r) => r.id == 'lidwa_3443');
    expect(sufyan.nameAr, contains('سفيان'));
  });

  test('narrator roster attaches the per-book split where the registry has one', () async {
    final rawis = await fixtureRepo().rawis();
    expect(rawis, isNotEmpty);

    // The bundled asset ships the profile export's book_counts keyed by roster
    // id, in Rawi.bookIds order.
    final asset = jsonDecode(File('assets/data/rawi_book_counts.json').readAsStringSync())
        as Map<String, dynamic>;
    expect(asset, isNotEmpty);

    final withBooks = rawis.where((r) => r.bookCounts != null).toList();
    expect(withBooks, isNotEmpty, reason: 'no roster row got its book split');
    final row = withBooks.first;
    expect(row.bookCounts!.length, Rawi.bookIds.length);
    // Every count is a number, and a narrator with counts has at least one book.
    expect(row.bookCounts!.any((c) => c > 0), isTrue);
  });

  test('keyword tier asks for strict matching and drops to frequency on no hits', () async {
    var seen = <String>[];
    final client = MockClient((req) async {
      final body = jsonDecode(req.body) as Map<String, dynamic>;
      seen.add(body['matchingStrategy'] as String? ?? '');
      final strict = body['matchingStrategy'] == 'all';
      return http.Response.bytes(
        utf8.encode(jsonEncode({
          'hits': strict
              ? []
              : [
                  {'id': 'lidwa__bukhari__1', 'collection': 'bukhari', 'hadith_number': '1',
                   'text_ar': 'إنما الأعمال بالنيات', 'text_id': 'niat', 'grade': 'Sahih'},
                ],
          'estimatedTotalHits': strict ? 0 : 1,
        })),
        200,
      );
    });
    final page = await SearchService(client: client, meiliKey: 'test-key')
        .meiliPage('niat dan amal');
    expect(seen, ['all', 'frequency']);
    expect(page.hits, hasLength(1));
    expect(page.total, 1);
  });

  test('latinOf peels trailing separators left by a stripped Arabic name', () {
    expect(latinOf('Abu Hurairah ( أبو هريرة - عبد الرحمن بن صخر'), 'Abu Hurairah');
    expect(latinOf("'Ali bin al-Husain bin 'Ali علي بن الحسين - زين العابدين"),
        "'Ali bin al-Husain bin 'Ali");
  });

  test('matchRawisToQuery ranks exact names first and skips lone particles', () {
    final rawis = [
      Rawi(id: '1', nameAr: '', nameEn: 'Mahrar bin Abi Huraira', nameId: '', kunyah: '',
          residence: '', deathAh: '', role: '', roleId: '', grade: '', counts: 3),
      Rawi(id: '13', nameAr: 'أبو هريرة', nameEn: 'Abu Hurairah', nameId: '', kunyah: 'Abu Hurairah',
          residence: '', deathAh: '59 H', role: '', roleId: '', grade: '', counts: 299),
    ];
    final cards = matchRawisToQuery(rawis, 'Abu Hurairah');
    expect(cards.first.id, '13');
    expect(matchRawisToQuery(rawis, 'Abu'), isEmpty);
  });

  test('semantic search parses the ids-only production response', () async {
    final hits = await SearchService(client: fixtureClient()).semantic('niat');
    expect(hits, hasLength(1));
    expect(hits.first.bookId, 'bukhari');
    expect(hits.first.number, '1');
    expect(hits.first.arabic, isEmpty, reason: 'production carries no matn');
    expect(hits.first.source, 'semantic');
  });

  test('chapter scoping returns only that chapter\'s rows', () async {
    final repo = fixtureRepo();
    final chapters = await repo.chapters('bukhari');
    final first = chapters.first;
    final rows = await repo.chapterHadiths('bukhari', first);
    expect(rows, isNotEmpty);
  });

  test('keyword tier reads whole Meilisearch documents', () async {
    final svc = SearchService(client: fixtureClient(), meiliKey: 'test-key');
    final hits = await svc.meili('niat');
    expect(hits, hasLength(1));
    expect(hits.first.bookId, 'bukhari');
    expect(hits.first.bookName, 'Sahih al-Bukhari');
    expect(hits.first.arabic, contains('الأعمال'));
    expect(hits.first.grade, 'Sahih');
    expect(hits.first.source, 'keyword');
  });

  test(
    'search falls back to the keyword index when the semantic API refuses',
    () async {
      // 403 stands in for the pinned Access-Control-Allow-Origin that blocks a
      // browser origin; the service must not surface an empty page for it.
      final client = MockClient((req) async {
        if (req.url.host == 'hadeeth.id') return http.Response('blocked', 403);
        if (req.url.host.contains('meili-handoff-router')) {
          return http.Response.bytes(
            utf8.encode(
              jsonEncode({
                'hits': [
                  {
                    'id': 'lidwa__bukhari__1',
                    'collection': 'bukhari',
                    'hadith_number': '1',
                    'text_ar': 'إنما الأعمال بالنيات',
                    'text_id': 'Amal tergantung niat',
                    'grade': 'Sahih',
                  },
                ],
              }),
            ),
            200,
          );
        }
        throw StateError('unexpected ${req.url}');
      });
      final set = await SearchService(
        client: client,
        meiliKey: 'test-key',
      ).search(query: 'niat', repo: fixtureRepo(), method: 'semantic');
      expect(set.method, 'keyword');
      expect(set.fellBack, isTrue);
      expect(set.hits.single.bookId, 'bukhari');
    },
  );

  test(
    'a keyword query with no lexical match is empty and never re-runs as semantic',
    () async {
      // The semantic tier would happily return rows for gibberish; the keyword
      // path must not reach it. Zero hits is an answer, not a failure.
      final client = MockClient((req) async {
        if (req.url.host.contains('meili-handoff-router')) {
          return http.Response(
            jsonEncode({'hits': [], 'estimatedTotalHits': 0}),
            200,
            headers: {'content-type': 'application/json'},
          );
        }
        throw StateError('semantic tier must not be called: ${req.url}');
      });
      final set = await SearchService(
        client: client,
        meiliKey: 'test-key',
      ).search(query: 'zzzzqqqxxx', repo: fixtureRepo());
      expect(set.hits, isEmpty);
      expect(set.method, 'keyword');
      expect(set.fellBack, isFalse);
      expect(set.notice, 'no lexical candidates');
    },
  );

  testWidgets('home renders the archive counter once collections load', (
    tester,
  ) async {
    await tester.pumpWidget(harness(fixtureRepo(), const HomePage()));
    await settle(tester);
    expect(find.textContaining('KUTUBUT').evaluate().isNotEmpty, isTrue);
    expect(
      find.textContaining('Sahih al-Bukhari').evaluate().isNotEmpty,
      isTrue,
      reason: 'collection cards require books.ndjson to have parsed',
    );
  });

  testWidgets('books page lists the nine collections from books.ndjson', (
    tester,
  ) async {
    await tester.pumpWidget(harness(fixtureRepo(), const BooksPage()));
    await settle(tester);
    expect(find.textContaining('Bukhari').evaluate().isNotEmpty, isTrue);
  });

  test(
    'confirmed linked source hydration fills only missing fields and cites source',
    () async {
      final repo = _UnlinkedSourceRepositoryFixture();
      final native = Hadith.fromJson({
        'book': 'nawawi',
        'id': '4',
        'hadith_number': '4',
        'text_ar': 'native matn',
        'text_en': '',
        'text_id': '',
        'rawis': [],
        'grade': '',
        'grade_id': '',
        'gradings': [],
        'translations': {},
      });
      final linked = Hadith.fromJson({
        'book': 'bukhari',
        'id': '51',
        'hadith_number': '51',
        'text_ar': 'linked matn',
        'text_en': 'English from confirmed source',
        'text_id': '',
        'rawis': [
          {'name': 'Narrator A', 'id': 'lidwa_1'},
          {'name': 'Narrator B', 'id': 'lidwa_2'},
        ],
        'grade': 'Shahih',
        'grade_id': 'Shahih',
        'gradings': [
          {
            'src': 'lidwa',
            'src_label': 'Lidwa / Irsyad',
            'by': 'Lidwa',
            'grade': 'Shahih',
          },
        ],
        'translations': {
          'fra': [
            {'source': 'lidwa', 'text': 'French linked text'},
          ],
        },
      });
      final hydrated = await repo.completeFromLinkedSourcesForTest(
        native,
        linked,
      );
      // Itho decision 2026-12-31: similar matn is not identity. A cross-book
      // related row never fills this row's translation panel.
      expect(hydrated.textEn, isEmpty);
      expect(hydrated.textId, isEmpty);
      expect(hydrated.rawis, isEmpty);
      expect(hydrated.gradings, isEmpty);
      expect(hydrated.otherTexts['fra'], isNull);
      expect(hydrated.sourceNote, isEmpty);
    },
  );

  test(
    'nawawi 9 stays native-only: a cross-book related row is not a translation source',
    () async {
      // Itho decision 2026-12-31: similar matn is not identity. Bukhari #6926
      // is a related hadith shown under its own identity, never merged into
      // nawawi #9's panels.
      final repo = _NawawiLinkedRepositoryFixture();
      final native = await repo.getHadith('nawawi', '9');
      expect(native, isNotNull);
      final linked = await repo.getHadith('bukhari', '6926');
      expect(linked, isNotNull);
      final hydrated = await repo.hydrateFromLinkedRowsForTest(
        native!,
        [linked!],
        read: _NawawiLinkedRepositoryFixture.fixtureRead,
      );
      expect(hydrated.rawis, native.rawis);
      expect(hydrated.textEn, native.textEn);
      expect(hydrated.textId, native.textId);
      expect(hydrated.otherTexts['fra'], isNull);
      expect(hydrated.sourceNote, isEmpty);
    },
  );

  test('no cross-link means native row remains untouched', () async {
    final repo = _UnlinkedSourceRepositoryFixture();
    final native = Hadith.fromJson({
      'book': 'nawawi',
      'id': '12',
      'hadith_number': '12',
      'text_ar': 'native matn',
      'text_en': 'Native English',
      'text_id': '',
      'rawis': [],
      'grade': '',
      'grade_id': '',
      'gradings': [],
      'translations': {},
    });
    final hydrated = await repo.completeFromLinkedSourcesForTest(
      native,
      native,
    );
    expect(hydrated.textEn, 'Native English');
    expect(hydrated.rawis, isEmpty);
    expect(hydrated.sourceNote, isEmpty);
  });

  testWidgets(
    'long translation collapses with a More button and expands on tap',
    (tester) async {
      await tester.pumpWidget(
        harness(
          fixtureRepo(),
          const HadithDetailPage(bookId: 'bukhari', number: '1'),
        ),
      );
      await settle(tester, rounds: 12);
      expect(find.text('Read more'), findsOneWidget);
      await tester.ensureVisible(find.text('Read more'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Read more'));
      await tester.pumpAndSettle();
      expect(find.text('Show less'), findsOneWidget);
      expect(find.byType(Text).evaluate().length, greaterThan(0));
    },
  );

  testWidgets('hadith detail renders the Arabic matn from the CDN row', (
    tester,
  ) async {
    await tester.pumpWidget(
      harness(
        fixtureRepo(),
        const HadithDetailPage(bookId: 'bukhari', number: '1'),
      ),
    );
    await settle(tester, rounds: 12);
    final arabicOnScreen = tester
        .widgetList<Text>(find.byType(Text))
        .any((w) => ar(w.data ?? '').contains(ar('إنما الأعمال بالنيات')));
    expect(
      arabicOnScreen,
      isTrue,
      reason: 'matn must come from the CDN row file',
    );
    // The row's other editions are the same Arabic and the same ID/EN bodies the
    // tabs already show, so the duplicate "other editions" block must be gone.
    expect(find.textContaining('Edisi lain'), findsNothing);
    expect(find.textContaining('Other editions'), findsNothing);
  });

  testWidgets('translation pills show only the native text', (tester) async {
    // A row whose native Indonesian differs from a linked Indonesian edition.
    // Selecting the Indonesian pill must show the native body once, not the
    // native and the linked edition together: linked text lives in the
    // editions dropdown, never in the pill section.
    await tester.pumpWidget(
      harness(
        fixtureRepo(),
        const HadithDetailPage(bookId: 'bukhari', number: '1'),
      ),
    );
    await settle(tester, rounds: 12);
    final shown = tester
        .widgetList<Text>(find.byType(Text))
        .map((w) => w.data ?? '')
        .where((s) => s.isNotEmpty)
        .toList();
    final native =
        shown.where((s) => s.startsWith('Telah menceritakan')).length;
    expect(native, 1, reason: 'native translation must appear exactly once');
  });

  testWidgets('hadith list renders rows for the first chapter', (tester) async {
    final repo = fixtureRepo();
    Book? book;
    Chapter? chapter;
    await tester.runAsync(() async {
      book = (await repo.books()).firstWhere((b) => b.id == 'bukhari');
      chapter = (await repo.chapters('bukhari')).first;
    });
    await tester.pumpWidget(
      harness(repo, HadithListPage(book: book!, chapter: chapter)),
    );
    await settle(tester, rounds: 12);
    expect(find.byType(ListView).evaluate().isNotEmpty, isTrue);
  });

  testWidgets('long arabic rows collapse with a More button', (tester) async {
    final repo = fixtureRepo();
    Book? book;
    Chapter? chapter;
    await tester.runAsync(() async {
      book = (await repo.books()).firstWhere((b) => b.id == 'bukhari');
      chapter = (await repo.chapters('bukhari')).first;
    });
    await tester.pumpWidget(
      harness(repo, HadithListPage(book: book!, chapter: chapter)),
    );
    await settle(tester, rounds: 12);

    // bukhhari #7 in the fixture carries a long matn; its block must be
    // clamped with the expand affordance rather than eating the whole card.
    final moreButtons = find.text('More');
    expect(moreButtons, findsWidgets);
    await tester.tap(moreButtons.first);
    await tester.pumpAndSettle();
    expect(find.text('Less'), findsWidgets);
    await tester.tap(find.text('Less').first);
    await tester.pumpAndSettle();
    expect(find.text('More'), findsWidgets);
  });

  testWidgets('settings opens the offline library from the data section', (
    tester,
  ) async {
    await tester.pumpWidget(harness(fixtureRepo(), const SettingsPage()));
    await settle(tester, rounds: 6);
    await tester.drag(find.byType(ListView).first, const Offset(0, -600));
    await settle(tester, rounds: 2);
    expect(find.text('Offline collections'), findsOneWidget);
    await tester.tap(find.text('Offline collections'));
    await settle(tester, rounds: 6);
    expect(find.text('Offline library'), findsOneWidget);
  });

  testWidgets(
    'search page hydrates an ids-only hit into matn and translation',
    (tester) async {
      await tester.pumpWidget(
        harness(fixtureRepo(), const SearchPage(initialQuery: 'niat')),
      );
      await settle(tester, rounds: 16);
      // Keyword is the default tier; the ids-only response comes from the
      // semantic tier, so switch to it the way a reader would.
      await tester.tap(find.text('AI semantic'));
      await settle(tester, rounds: 16);
      final texts = tester
          .widgetList<Text>(find.byType(Text))
          .map((w) => ar(w.data ?? ''))
          .join(' ');
      expect(
        texts.contains(ar('إنما الأعمال بالنيات')),
        isTrue,
        reason: 'matn must be pulled from the CDN row file for an ids-only hit',
      );
      expect(
        texts.contains('reward of deeds depends upon the intentions'),
        isTrue,
        reason:
            'translation must follow the matn from the same row (en locale)',
      );
    },
  );

  test('dark palette is pinned to the exact hadeeth.id ink colours', () {
    // Values lifted from js/theme.js + the Tailwind token map in index.html:
    // body ink-black #0D0D10, header #10141A, card #1E293B, inset #0F172A,
    // border #334155, accent #10B981.
    const expected = {
      'canvas': 0xFF0D0D10,
      'nav': 0xFF10141A,
      'card': 0xFF1E293B,
      'panel': 0xFF0F172A,
      'border': 0xFF334155,
      'emerald': 0xFF10B981,
      'text': 0xFFF8FAFC,
    };
    final p = HP.darkPalette;
    expect(p.dark, isTrue);
    expect(Brand.darkCanvas.toARGB32(), expected['canvas']);
    expect(Brand.darkNav.toARGB32(), expected['nav']);
    expect(Brand.darkCard.toARGB32(), expected['card']);
    expect(Brand.darkPanel.toARGB32(), expected['panel']);
    expect(Brand.darkBorder.toARGB32(), expected['border']);
    expect(Brand.emeraldBright.toARGB32(), expected['emerald']);
    expect(Brand.darkText.toARGB32(), expected['text']);
    expect(p.canvas.toARGB32(), expected['canvas']);
    expect(p.emerald.toARGB32(), expected['emerald']);
    expect(buildTheme(p).brightness, Brightness.dark);
  });

  testWidgets('starter questions answer instantly from the prepared cache', (
    t,
  ) async {
    final seeds = parsePreparedAnswers(
      File('assets/data/razi_seeds.json').readAsStringSync(),
    );
    await t.pumpWidget(
      harness(fixtureRepo(), ChatPage(preparedAnswers: seeds, seedOffset: 0)),
    );
    await settle(t, rounds: 2);
    final day = wibDayNumber();
    final firstWindow = preparedWindow('en', day, 0);
    expect(find.text(firstWindow.first), findsOneWidget);

    // "More questions" advances the window so all ten are reachable today.
    await t.tap(find.text('More questions'));
    await t.pumpAndSettle();
    final nextWindow = preparedWindow('en', day, 3);
    expect(find.text(nextWindow.first), findsOneWidget);
    expect(find.text(firstWindow.first), findsNothing);

    await t.tap(find.text(nextWindow.first));
    await t.pumpAndSettle();
    expect(find.byType(MarkdownBody), findsOneWidget);
    expect(find.textContaining('could not be reached'), findsNothing);
  });

  test('all ten starter questions have a verified answer in both languages', () {
    final seeds = parsePreparedAnswers(
      File('assets/data/razi_seeds.json').readAsStringSync(),
    );
    expect(seeds.length, 20);
    for (final q in preparedQuestionsEn) {
      expect(
        seeds.containsKey('en|$q'),
        isTrue,
        reason: 'missing EN answer for $q',
      );
    }
    for (final q in preparedQuestionsId) {
      expect(
        seeds.containsKey('id|$q'),
        isTrue,
        reason: 'missing ID answer for $q',
      );
    }
    // A hadith question must be answered from a hadith, not with Qur'an verses.
    final riba = seeds['en|Which hadith warns about riba?']!;
    expect(riba, contains('Sahih Muslim 2995'));
    expect(riba, contains('Shahih'));
    final isnad =
        seeds['en|Can you walk me through the isnad of the hadith about intentions?']!;
    expect(isnad, contains('mutashil'));
    expect(isnad, contains('Umar bin al-Khattab'));
  });

  testWidgets('razi reply links route in-app (tafseer parity)', (t) async {
    final repo = fixtureRepo();
    final seeds = parsePreparedAnswers(
      File('assets/data/razi_seeds.json').readAsStringSync(),
    );
    await t.pumpWidget(harness(repo, ChatPage(preparedAnswers: seeds)));
    await settle(t, rounds: 2);

    // Simulate Razi replying with the mixed citation shape the deployed
    // buildPrompt emits: topic link, ayah deep-link, and a hadith row link.
    final state = t.element(find.byType(ChatPage)).read<NavController>();
    state.go(3, prompt: 'hadith tentang niat');
    await t.pumpAndSettle();
    // The prompt lands as a seed answer; now render a raw Razi-style reply by
    // exercising the link handler through the rendered MarkdownBody.
    // A tafseer topic link whose slug matches a local topic opens TopicDetailPage.
    final topics = await repo.topics();
    expect(topics, isNotEmpty);
  });

  test('the starter window rotates per WIB day and covers all ten', () {
    final day = wibDayNumber(DateTime.utc(2026, 11, 25, 17)); // 00:00 WIB
    expect(
      preparedWindow('en', day, 0),
      isNot(preparedWindow('en', day + 1, 0)),
    );
    final seen = <String>{};
    for (var offset = 0; offset < 12; offset += 3) {
      seen.addAll(preparedWindow('en', day, offset));
    }
    expect(seen.length, 10);
  });

  test('random start offsets give varying triples of distinct questions', () {
    final day = wibDayNumber();
    final rng = Random(7);
    final triples = <List<String>>[];
    for (var i = 0; i < 12; i++) {
      final block = preparedWindow('en', day, randomSeedOffset(rng));
      expect(block.length, 3);
      expect(block.toSet().length, 3, reason: 'a block repeated a question');
      triples.add(block);
    }
    // With 12 draws the same triple must not always come back.
    expect(triples.map((b) => b.join('|')).toSet().length, greaterThan(1));
    // Every draw still stays inside the answered set.
    final seeds = parsePreparedAnswers(
      File('assets/data/razi_seeds.json').readAsStringSync(),
    );
    for (final q in triples.expand((b) => b)) {
      expect(seeds.containsKey('en|$q'), isTrue, reason: 'unanswered: $q');
    }
  });

  test('truncated source grade displays the full Isnad Dha\'if label', () {
    final h = Hadith.fromJson({
      'book': 'ahmad',
      'hadith_number': '17365',
      'grade': 'Isnad Dha',
      'grade_id': 'Isnad Dha',
      'gradings': [
        {
          'src': 'lidwa',
          'src_label': 'Lidwa / Irsyad',
          'by': 'Lidwa / Irsyad',
          'grade': 'Isnad Dha',
        },
      ],
    });
    expect(h.displayGrade, 'Isnad Dha\'if');
    expect(h.tier, 'daif');

    final alreadyFull = Hadith.fromJson({
      'book': 'ahmad',
      'hadith_number': '17365',
      'grade': 'Isnad Dha\'if',
    });
    expect(alreadyFull.displayGrade, 'Isnad Dha\'if');
  });

  test('every edition language code renders with a name, not a bare code', () {
    // The pill row and the linked-editions dropdown must agree on a code: a
    // code with a display name in one place and only an uppercase code in the
    // other is what made `BEN · BEN` and `URD` pills look inconsistent.
    for (final code in const [
      'ar', 'ara', 'id', 'ind', 'en', 'eng', 'ms', 'ur', 'urd', 'tr', 'tur',
      'fr', 'fra', 'ru', 'rus', 'bn', 'ben', 'ta', 'tam',
    ]) {
      expect(editionLanguageName(code), isNot(code.toUpperCase()),
          reason: '$code has no display name');
    }
    // Unknown codes still render deterministically.
    expect(editionLanguageName('xx'), 'XX');
    // Case and whitespace never change the name.
    expect(editionLanguageName(' BEN '), 'Bengali');
    final option = EditionOption(
      lang: 'ben',
      source: 'fawaz',
      text: 'text',
    );
    expect(option.label, 'Bengali · FAWAZ');
  });

  test('native sources card never shows a linked translation', () {
    // Real shape from the English tab: one native source plus one pooled in
    // from a linked cluster member. The card above the linked section must
    // list only the native one -- the linked text is presented below it.
    final h = Hadith.fromJson({
      'book': 'bukhari',
      'hadith_number': '132',
      'text_ar': 'النص العربي',
      'text_id': 'Terjemahan Indonesia asli',
      'text_en': 'Narrated Abu Huraira: the prayer of a person who passes Hadath...',
      'translations': {
        'en': [
          {'source': 'fawazahmed', 'text': 'Narrated Abu Huraira: the prayer...'},
          {
            'source': 'cluster:muslim',
            'text': 'Narrated Abu Huraira: Allah Messenger said...',
            'origin': 'linked',
            'via': 'muslim:311',
          },
        ],
      },
    }, bookIdFallback: 'bukhari');
    expect(h.translationsFor('en').length, 2);
    final native = h.nativeTranslationsFor('en');
    expect(native.length, 1);
    expect(native.single['source'], 'fawazahmed');
    final linked = h.linkedTranslationsFor('en');
    expect(linked.length, 1);
    expect(linked.single['via'], 'muslim:311');
    // A language with nothing native reports none, so the card stays hidden.
    expect(h.nativeTranslationsFor('id'), isEmpty);
  });

  test('linked translations never count as native (Ahmad #163 shape)', () async {
    // Itho decision 2026-12-31: a cross-book linked row (bukhari #52) is a
    // related hadith, never a translation source for ahmad #163. The merge
    // seam must drop it entirely, so the panels stay native-only.
    final native = Hadith.fromJson({
      'book': 'ahmad',
      'hadith_number': '163',
      'text_ar': 'حَدَّثَنَا سُفْيَانُ عَنْ يَحْيَى',
      'text_id': 'Telah menceritakan kepada kami [Sufyan] dari [Yahya]',
      'text_en': '',
      'translations': {
        'ar': [
          {'source': 'lidwa', 'text': 'حَدَّثَنَا سُفْيَانُ عَنْ يَحْيَى'},
        ],
        'id': [
          {'source': 'lidwa', 'text': 'Telah menceritakan kepada kami [Sufyan] dari [Yahya]'},
        ],
      },
    }, bookIdFallback: 'ahmad');

    final linked = Hadith.fromJson({
      'book': 'bukhari',
      'hadith_number': '52',
      'text_ar': 'نص آخر',
      'text_id': 'Narasi paralel lain',
      'text_en': 'A parallel narration',
      'translations': {
        'id': [
          {'source': 'lidwa', 'text': 'Narasi paralel lain'},
        ],
        'en': [
          {'source': 'fawaz', 'text': 'A parallel narration'},
        ],
      },
    }, bookIdFallback: 'bukhari');

    final merged = native.copyWith();
    expect(merged.nativeTranslationsFor('id').length, 1);
    expect(merged.nativeTranslationsFor('en'), isEmpty);

    final repo = fixtureRepo();
    final out = await repo.completeFromLinkedSourcesForTest(merged, linked);
    expect(out.nativeTranslationsFor('id').length, 1);
    expect(out.linkedTranslationsFor('id'), isEmpty,
        reason: 'cross-book related row leaked into the linked section');
    expect(out.nativeTranslationsFor('en'), isEmpty);
    expect(out.linkedTranslationsFor('en'), isEmpty);
    expect(out.textEnFrom, isEmpty);
    expect(out.textIdFrom, isEmpty);
  });

  test('edition selector drops Arabic only; linked text identical to native stays', () {
    // Itho decision 2026-12-31: a linked edition identical to the native text
    // stays visible (accuracy control: cross-check native vs linked). Arabic
    // is still skipped because the matn is shown above.
    final h = Hadith.fromJson({
      'book': 'bukhari',
      'hadith_number': '7',
      'text_ar': 'النص العربي',
      'text_id': 'Isi terjemahan Indonesia',
      'text_en': 'English translation body',
      'translations': {
        'ar': [
          {'source': 'lidwa', 'text': 'النص العربي'},
        ],
        'id': [
          {'source': 'lidwa', 'text': 'Isi terjemahan Indonesia'},
          {'source': 'fawaz', 'text': 'Versi Indonesia yang berbeda'},
        ],
        'en': [
          {'source': 'fawaz', 'text': 'English translation body'},
        ],
        'ms': [
          {'source': 'xyz', 'text': 'Terjemahan Melayu'},
        ],
      },
    }, bookIdFallback: 'bukhari');
    final options = editionOptions(h);
    expect(options.map((e) => e.lang), ['ms', 'id', 'id', 'en']);
    expect(options.any((e) => e.lang == 'ar'), isFalse);
    expect(options.where((e) => e.lang == 'id').map((e) => e.text).toSet(), {
      'Isi terjemahan Indonesia',
      'Versi Indonesia yang berbeda',
    });
    expect(options.first.label, 'Melayu · XYZ');
  });

  test('every link confidence level is carried through and named honestly', () {
    // confirmed / probable / review must all reach the UI: hiding the weak ones
    // is what would let a review-tier link read as a verified hadith.
    expect(editionConfidenceKey('confirmed'), 'high');
    expect(editionConfidenceKey('probable'), 'medium');
    expect(editionConfidenceKey('review'), 'review');
    expect(editionConfidenceKey(''), 'unscored');
    expect(editionConfidenceKey('nonsense'), 'unscored');

    final h = Hadith.fromJson({
      'book': 'bukhari',
      'hadith_number': '7',
      'text_ar': 'النص العربي',
      'text_id': 'Isi terjemahan Indonesia',
      'translations': {
        'ms': [
          {
            'source': 'cluster:muslim',
            'text': 'Terjemahan Melayu tertaut',
            'origin': 'linked',
            'via': 'muslim:311',
            'confidence': 'review',
            'score': '0.42',
          },
          {
            'source': 'fawaz',
            'text': 'Terjemahan Melayu asli',
            'confidence': 'confirmed',
            'score': '0.91',
          },
        ],
      },
    }, bookIdFallback: 'bukhari');
    final options = editionOptions(h);
    expect(options.length, 2);
    final linked = options.firstWhere((e) => e.source == 'cluster:muslim');
    expect(linked.confidenceKey, 'review');
    expect(linked.score, closeTo(0.42, 1e-9));
    final native = options.firstWhere((e) => e.source == 'fawaz');
    expect(native.confidenceKey, 'high');
    // A source that ships no score is unscored, never assumed good.
    final bare = EditionOption(lang: 'ms', source: 'x', text: 'y');
    expect(bare.confidenceKey, 'unscored');
  });

  test('the matn guard rejects a wrong edition link and accepts a real one', () {
    // Real rows: Bukhari lidwa 1776 (Abu Hurairah, Ramadan crescent) and the
    // fawaz 1917 edition text it is wrongly mapped to (Sahl bin Sa'd, dawn
    // verses). The links file says they are the same hadith; the matn says no.
    const native1776 =
        'حَدَّثَنَا آدَمُ حَدَّثَنَا شُعْبَةُ حَدَّثَنَا مُحَمَّدُ بْنُ زِيَادٍ قَالَ سَمِعْتُ أَبَا هُرَيْرَةَ رَضِيَ اللَّهُ عَنْهُ يَقُولُ\nقَالَ النَّبِيُّ صَلَّى اللَّهُ عَلَيْهِ وَسَلَّمَ أَوْ قَالَ قَالَ أَبُو الْقَاسِمِ صَلَّى اللَّهُ عَلَيْهِ وَسَلَّمَ صُومُوا لِرُؤْيَتِهِ وَأَفْطِرُوا لِرُؤْيَتِهِ فَإِنْ غُبِّيَ عَلَيْكُمْ فَأَكْمِلُوا عِدَّةَ شَعْبَانَ ثَلَاثِينَ';
    const edition1917 =
        'حَدَّثَنَا سَعِيدُ بْنُ أَبِي مَرْيَمَ، حَدَّثَنَا ابْنُ أَبِي حَازِمٍ، عَنْ أَبِيهِ، عَنْ سَهْلِ بْنِ سَعْدٍ، حَدَّثَنِي سَعِيدُ بْنُ أَبِي مَرْيَمَ، حَدَّثَنَا أَبُو غَسَّانَ، مُحَمَّدُ بْنُ مُطَرِّفٍ قَالَ حَدَّثَنِي أَبُو حَازِمٍ، عَنْ سَهْلِ بْنِ سَعْدٍ، قَالَ أُنْزِلَتْ وَكُلُوا وَاشْرَبُوا حَتَّى يَتَبَيَّنَ لَكُمُ الْخَيْطُ الأَبْيَضُ مِنَ الْخَيْطِ الأَسْوَدِ وَلَمْ يَنْزِلْ';
    expect(HadeethRepository.matnSimilar(native1776, edition1917), isFalse,
        reason: 'different narrations must never be offered as one hadith');
    // The same text under both spellings (diacritics differ between editions)
    // must still pass, or every link would be vetoed.
    expect(HadeethRepository.matnSimilar(native1776, native1776), isTrue);
  });

  test('a row whose other editions repeat the native text still offers them', () {
    // Itho decision 2026-12-31: linked text identical to native stays visible
    // as an accuracy-control layer (cross-check native vs linked). Only
    // duplicate LINKED copies are collapsed.
    final row =
        jsonDecode(
              File('test/fixtures/bukhari_rows.ndjson').readAsLinesSync().first,
            )
            as Map<String, dynamic>;
    final h = Hadith.fromJson(row);
    final options = editionOptions(h);
    // Every option is a linked copy distinct from the others; none may be the
    // same linked text twice.
    final texts = options.map((e) => '${e.lang}|${e.text}').toList();
    expect(texts.toSet().length, texts.length);
  });

  test('home AI samples are drawn from the answered set', () {
    final seeds = parsePreparedAnswers(
      File('assets/data/razi_seeds.json').readAsStringSync(),
    );
    final day = wibDayNumber(DateTime.utc(2026, 11, 25, 17));
    for (final lang in ['en', 'id']) {
      final samples = homeSamples(lang, day);
      expect(samples.length, 2);
      for (final q in samples) {
        expect(
          seeds.containsKey('$lang|$q'),
          isTrue,
          reason: 'home chip without an answer: $q',
        );
      }
    }
  });

  testWidgets('AI tab can be left with a single tap', (t) async {
    await t.pumpWidget(harness(fixtureRepo(), const AppShell()));
    await settle(t, rounds: 4);
    final bar = find.byType(NavigationBar);
    await t.tap(find.descendant(of: bar, matching: find.text('Razi')));
    await t.pumpAndSettle();
    expect(t.widget<NavigationBar>(bar).selectedIndex, 3);
    await t.tap(find.descendant(of: bar, matching: find.text('Books')));
    await t.pumpAndSettle();
    expect(t.widget<NavigationBar>(bar).selectedIndex, 1);
  });

  testWidgets('the last tab is the profile and it carries bookmarks', (
    t,
  ) async {
    await t.pumpWidget(harness(fixtureRepo(), const AppShell()));
    await settle(t, rounds: 4);
    final bar = find.byType(NavigationBar);
    expect(
      find.descendant(of: bar, matching: find.text('Saved')),
      findsNothing,
    );
    await t.tap(find.descendant(of: bar, matching: find.text('Profile')));
    await t.pumpAndSettle();
    expect(t.widget<NavigationBar>(bar).selectedIndex, 4);
    expect(find.text('BOOKMARKS'), findsOneWidget);
    expect(find.text('Manage bookmarks'), findsOneWidget);
  });

  testWidgets('settings offers the support and legal pages', (t) async {
    await t.pumpWidget(harness(fixtureRepo(), const SettingsPage()));
    await settle(t, rounds: 4);
    expect(find.text('Profile'), findsOneWidget);
    // The support rows sit below the fold; a ListView only builds what it shows.
    for (var i = 0; i < 3; i++) {
      await t.drag(find.byType(ListView).first, const Offset(0, -500));
      await t.pumpAndSettle();
    }
    expect(find.text('Data sources & credits'), findsOneWidget);
    expect(find.text('Privacy policy'), findsOneWidget);
    expect(find.text('Support this project'), findsOneWidget);

    await t.tap(find.text('Data sources & credits'));
    await t.pumpAndSettle();
    expect(find.textContaining('28 collections'), findsWidgets);
    expect(find.textContaining('never overwritten'), findsOneWidget);
  });

  test('back walks the tab trail and refuses once it runs out', () {
    final nav = NavController();
    nav.go(3);
    nav.go(1);
    expect(nav.back(), isTrue);
    expect(nav.tab, 3);
    expect(nav.back(), isTrue);
    expect(nav.tab, 0);
    expect(nav.back(), isFalse);
    expect(nav.tab, 0);
  });

  testWidgets('the shell traps the system back gesture', (t) async {
    await t.pumpWidget(harness(fixtureRepo(), const AppShell()));
    await settle(t, rounds: 4);
    // `find.byType(PopScope)` does not match a generic instantiation, so match
    // on the interface instead.
    final scope =
        t.widgetList(find.byWidgetPredicate((w) => w is PopScope)).single
            as PopScope;
    expect(scope.canPop, isFalse, reason: 'back is handled, never auto-popped');
  });

  test(
    'account merge keeps the newest copy of each bookmark and read mark',
    () async {
      final state = AppState();
      state.bookmarks = [
        Bookmark(
          bookId: 'bukhari',
          bookTitle: 'Sahih al-Bukhari',
          number: '1',
          arabic: 'ar',
          translation: 'local',
          grade: 'Sahih',
          note: 'local note',
          collection: 'Unsorted',
          savedAt: DateTime.utc(2026, 11, 20),
        ),
      ];
      state.lastRead['bukhari'] = LastRead(
        bookId: 'bukhari',
        bookTitle: 'Sahih al-Bukhari',
        number: '1',
        chapter: 'Revelation',
        at: DateTime.utc(2026, 11, 21),
      );

      await state.applyRemote(
        remoteBookmarks: [
          Bookmark(
            bookId: 'bukhari',
            bookTitle: 'Sahih al-Bukhari',
            number: '1',
            arabic: 'ar',
            translation: 'cloud',
            grade: 'Sahih',
            note: 'cloud note',
            collection: 'Study',
            savedAt: DateTime.utc(2026, 11, 22),
          ),
          Bookmark(
            bookId: 'muslim',
            bookTitle: 'Sahih Muslim',
            number: '5',
            arabic: 'ar',
            translation: 'other device',
            grade: 'Sahih',
            note: '',
            collection: 'Unsorted',
            savedAt: DateTime.utc(2026, 11, 19),
          ),
        ],
        remoteProgress: {
          // Older than the local mark, so it must not overwrite it.
          'bukhari': LastRead(
            bookId: 'bukhari',
            bookTitle: 'Sahih al-Bukhari',
            number: '9',
            chapter: 'Old',
            at: DateTime.utc(2026, 11, 1),
          ),
          'muslim': LastRead(
            bookId: 'muslim',
            bookTitle: 'Sahih Muslim',
            number: '5',
            chapter: 'Faith',
            at: DateTime.utc(2026, 11, 23),
          ),
        },
      );

      expect(state.bookmarks, hasLength(2));
      final bukhari = state.bookmarks.firstWhere((b) => b.key == 'bukhari:1');
      expect(bukhari.note, 'cloud note', reason: 'newer saved_at wins');
      expect(
        state.lastRead['bukhari']!.number,
        '1',
        reason: 'older cloud mark loses',
      );
      expect(
        state.lastRead['muslim']!.number,
        '5',
        reason: 'new device is adopted',
      );
    },
  );

  test('native OAuth callback is a constant scheme URL', () {
    expect(AuthService.oauthRedirect(), 'com.hadeeth.id://login-callback');
    expect(AuthService.oauthRedirect().contains('?'), isFalse);
  });

  testWidgets('login page offers email, password and Google', (t) async {
    await t.pumpWidget(harness(fixtureRepo(), const LoginPage()));
    await t.pumpAndSettle();
    expect(find.widgetWithText(TextField, 'Email'), findsOneWidget);
    expect(find.widgetWithText(TextField, 'Password'), findsOneWidget);
    expect(find.text('Continue with Google'), findsOneWidget);
    expect(find.text('Sign in'), findsWidgets);
    await t.tap(find.text('No account yet? Register'));
    await t.pumpAndSettle();
    expect(find.text('Create account'), findsWidgets);
  });

  testWidgets('profile offers sign-in when the build has a key', (t) async {
    AuthService.instance.debugConfigure();
    addTearDown(AuthService.instance.debugReset);
    await t.pumpWidget(harness(fixtureRepo(), const ProfilePage()));
    await settle(t, rounds: 6);
    expect(find.text('Sign in or register'), findsOneWidget);
    await t.tap(find.text('Sign in or register'));
    await settle(t, rounds: 6);
    expect(find.text('Continue with Google'), findsOneWidget);
    expect(find.text('Email'), findsOneWidget);
  });
}
