import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../data/hadeeth_repository.dart';
import '../data/search_service.dart';
import '../models.dart';
import '../state/app_state.dart';
import '../theme.dart';
import 'hadith_detail_page.dart';
import 'scholar_page.dart';
import 'widgets.dart';

class SearchPage extends StatefulWidget {
  const SearchPage({super.key, this.initialQuery, this.onlySahih = false});

  final String? initialQuery;
  final bool onlySahih;

  @override
  State<SearchPage> createState() => _SearchPageState();
}

class _SearchPageState extends State<SearchPage> {
  late final TextEditingController _controller;
  final FocusNode _focus = FocusNode();
  List<SearchHit> _results = [];
  List<Book> _books = [];
  // Keyword is the default tier; semantic is an explicit choice. A keyword
  // query that matches nothing stays empty and offers semantic as an action.
  String _mode = 'keyword';
  String _bookFilter = 'all';
  bool _loading = false;
  String? _error;
  String _engine = '';
  String _notice = '';
  int? _total;
  List<Rawi> _narrators = const [];
  bool _hasMore = false;
  bool _loadingMore = false;
  bool _hydrating = false;
  bool _didSearch = false;
  int _searchSeq = 0;

  @override
  void initState() {
    super.initState();
    _controller = TextEditingController(text: widget.initialQuery ?? '');
    _loadBooks();
    if ((widget.initialQuery ?? '').isNotEmpty) {
      WidgetsBinding.instance.addPostFrameCallback((_) => _run());
    } else {
      WidgetsBinding.instance.addPostFrameCallback((_) => _focus.requestFocus());
    }
  }

  @override
  void dispose() {
    _controller.dispose();
    _focus.dispose();
    super.dispose();
  }

  Future<void> _loadBooks() async {
    try {
      final books = await context.read<HadeethRepository>().books();
      if (mounted) setState(() => _books = books);
    } catch (_) {}
  }

  Future<void> _run() async {
    final q = _controller.text.trim();
    if (q.isEmpty) return;
    _focus.unfocus();
    final seq = ++_searchSeq;
    setState(() {
      _loading = true;
      _error = null;
      _results = [];
      _engine = '';
      _notice = '';
      _didSearch = true;
      _total = null;
      _hasMore = false;
      _narrators = const [];
    });
    final service = context.read<SearchService>();
    final repo = context.read<HadeethRepository>();
    final set = await service.search(query: q, repo: repo, bookFilter: _bookFilter, method: _mode);
    if (!mounted || seq != _searchSeq) return;
    if (set.method == 'error') {
      setState(() {
        _loading = false;
        _error = set.engine;
      });
      return;
    }
    var hits = set.hits;
    setState(() {
      _results = hits;
      _loading = false;
      _engine = set.fellBack ? 'fallback: ${set.engine}' : set.engine;
      _notice = set.notice;
      _total = set.total;
      _hasMore = set.hasMore;
    });
    // A query that names a narrator should lead with the person, exactly as
    // the web edition does. The roster is cached by the repository, so the
    // second search costs nothing.
    _matchNarrators(q, seq);
    await _hydrate();
    if (!mounted || seq != _searchSeq) return;
    // The API returns ids only, so a grade filter can only be applied once the
    // matn rows have been pulled from the CDN.
    if (widget.onlySahih) {
      setState(() {
        _results = _results.where((h) => h.grade.toLowerCase().contains('sahih') || h.grade.toLowerCase().contains('shahih')).toList();
      });
    }
  }

  /// Next page of the same query: same ranking, offset moved forward.
  Future<void> _loadMore() async {
    if (_loadingMore || !_hasMore) return;
    final q = _controller.text.trim();
    if (q.isEmpty) return;
    final seq = _searchSeq;
    setState(() => _loadingMore = true);
    try {
      final set = await context.read<SearchService>().search(
            query: q,
            repo: context.read<HadeethRepository>(),
            bookFilter: _bookFilter,
            method: _mode,
            offset: _results.length,
          );
      if (!mounted || seq != _searchSeq) return;
      final seen = _results.map((h) => '${h.bookId}|${h.number}').toSet();
      final fresh = set.hits.where((h) => seen.add('${h.bookId}|${h.number}')).toList();
      setState(() {
        _results.addAll(fresh);
        _total = set.total ?? _total;
        _hasMore = set.hasMore && fresh.isNotEmpty;
        _loadingMore = false;
      });
      await _hydrate();
    } catch (_) {
      if (mounted) setState(() => _loadingMore = false);
    }
  }

  Future<void> _matchNarrators(String q, int seq) async {
    try {
      final rawis = await context.read<HadeethRepository>().rawis();
      if (!mounted || seq != _searchSeq) return;
      final cards = matchRawisToQuery(rawis, q);
      if (mounted) setState(() => _narrators = cards);
    } catch (_) {/* narrator cards are an extra, never a failed search */}
  }

  /// Switching tier re-runs an existing query so the reader sees the other
  /// engine's answer without retyping.
  void _setMode(String mode) {
    if (_mode == mode) return;
    setState(() => _mode = mode);
    if (_didSearch && _controller.text.trim().isNotEmpty) _run();
  }

  /// Semantic hits come back as ids; pull the matn + translation for display.
  Future<void> _hydrate() async {
    final repo = context.read<HadeethRepository>();
    final missing = _results.where((h) => h.arabic.isEmpty).toList();
    if (missing.isEmpty) return;
    setState(() => _hydrating = true);
    // Resolve in small parallel batches: each hit is one range request, and the
    // whole result page is at most 20 rows.
    for (var start = 0; start < missing.length; start += 5) {
      final batch = missing.skip(start).take(5).toList();
      await Future.wait(batch.map((hit) async {
        try {
          final h = await repo.getHadith(hit.bookId, hit.number);
          if (h == null || !mounted) return;
          final i = _results.indexWhere((r) => r.id == hit.id && r.bookId == hit.bookId);
          if (i < 0) return;
          setState(() {
            _results[i] = SearchHit(
              id: hit.id,
              bookId: hit.bookId,
              bookName: hit.bookName,
              number: hit.number,
              arabic: h.textAr,
              translation: h.translation(context.read<AppState>().lang),
              english: h.textEn,
              grade: h.grade.isNotEmpty ? h.grade : hit.grade,
              source: hit.source,
            );
          });
        } catch (_) {}
      }));
    }
    if (mounted) setState(() => _hydrating = false);
  }

  @override
  Widget build(BuildContext context) {
    final p = context.p;
    final state = context.watch<AppState>();
    final lang = state.lang;

    return Scaffold(
      body: SafeArea(
        bottom: false,
        child: Column(
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 12, 16, 10),
              child: Row(
                children: [
                  const BackButton2(),
                  const SizedBox(width: 10),
                  Expanded(
                    child: TextField(
                      controller: _controller,
                      focusNode: _focus,
                      textInputAction: TextInputAction.search,
                      onSubmitted: (_) => _run(),
                      style: HText.body.copyWith(color: p.textPrimary, fontSize: 14),
                      decoration: InputDecoration(
                        isDense: true,
                        hintText: t('Search by meaning or phrase…', 'Cari berdasarkan makna atau frasa…', lang),
                        hintStyle: HText.bodySm.copyWith(color: p.textMuted),
                        prefixIcon: Icon(Icons.search_rounded, size: 19, color: p.gold),
                        suffixIcon: _controller.text.isEmpty
                            ? null
                            : GestureDetector(
                                onTap: () => setState(() => _controller.clear()),
                                child: Icon(Icons.close_rounded, size: 17, color: p.textMuted),
                              ),
                        filled: true,
                        fillColor: p.card,
                        contentPadding: const EdgeInsets.symmetric(vertical: 13),
                        border: OutlineInputBorder(borderRadius: BorderRadius.circular(14), borderSide: BorderSide(color: p.border)),
                        enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(14), borderSide: BorderSide(color: p.border)),
                        focusedBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(14), borderSide: BorderSide(color: p.emerald)),
                      ),
                    ),
                  ),
                ],
              ),
            ),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 16),
              child: Row(
                children: [
                  // The three tier chips and the collection filter share one
                  // line, so the filter shrinks (ellipsis) rather than pushing
                  // the row past the edge on a narrow phone.
                  Expanded(
                    child: SingleChildScrollView(
                      scrollDirection: Axis.horizontal,
                      child: Row(
                        children: [
                          ChipButton(label: t('Keyword', 'Kata kunci', lang), selected: _mode == 'keyword', onTap: () => _setMode('keyword')),
                          const SizedBox(width: 8),
                          ChipButton(label: t('AI semantic', 'AI semantik', lang), selected: _mode == 'semantic', onTap: () => _setMode('semantic')),
                          const SizedBox(width: 8),
                          ChipButton(label: t('Offline', 'Luring', lang), selected: _mode == 'offline', onTap: () => _setMode('offline')),
                        ],
                      ),
                    ),
                  ),
                  const SizedBox(width: 8),
                  Flexible(
                    child: GestureDetector(
                      onTap: _pickBook,
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Icon(Icons.tune_rounded, size: 15, color: p.textMuted),
                          const SizedBox(width: 5),
                          Flexible(
                            child: Text(
                              _bookFilter == 'all' ? t('All collections', 'Semua kitab', lang) : _bookFilter,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: HText.labelSm.copyWith(color: p.textSecondary, fontSize: 10),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 10),
            Expanded(child: _body(context, state, lang)),
          ],
        ),
      ),
    );
  }

  Widget _body(BuildContext context, AppState state, String lang) {
    final p = context.p;
    if (_loading) return const LoadingBlock(message: 'Searching the archive…');
    if (_error != null) {
      return EmptyState(
        icon: Icons.wifi_off_rounded,
        title: t('Search unavailable', 'Pencarian tidak tersedia', lang),
        message: _error!,
        action: Column(
          children: [
            SecondaryButton(label: t('Retry', 'Coba lagi', lang), icon: Icons.refresh_rounded, onTap: _run),
            const SizedBox(height: 8),
            Text(
              _mode == 'offline' ? t('Offline keyword search only covers downloaded collections.', 'Pencarian luring hanya mencakup kitab yang diunduh.', lang) : t('Semantic search needs a connection to hadeeth.id.', 'Pencarian semantik butuh koneksi ke hadeeth.id.', lang),
              style: HText.labelSm.copyWith(color: p.textMuted, fontSize: 9.5),
              textAlign: TextAlign.center,
            ),
          ],
        ),
      );
    }
    if (_results.isEmpty) {
      // A search ran and returned zero: say so, name the notice, and offer the
      // semantic engine as an explicit action instead of silently re-running.
      if (_didSearch && _mode != 'semantic') {
        return Center(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(24, 12, 24, 24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Icon(Icons.search_off_rounded, size: 56, color: p.textMuted),
                const SizedBox(height: 14),
                Text(
                  t('No results for "${_controller.text.trim()}"', 'Tidak ada hasil untuk "${_controller.text.trim()}"', lang),
                  textAlign: TextAlign.center,
                  style: HText.h3.copyWith(color: p.textPrimary, fontSize: 16),
                ),
                const SizedBox(height: 6),
                Text(
                  t('No exact word matched in the keyword index.', 'Tidak ada kata yang cocok persis di indeks kata kunci.', lang),
                  textAlign: TextAlign.center,
                  style: HText.bodySm.copyWith(color: p.textMuted),
                ),
                if (_notice.isNotEmpty) ...[
                  const SizedBox(height: 10),
                  Text(
                    _notice,
                    textAlign: TextAlign.center,
                    style: HText.labelSm.copyWith(color: p.textMuted, fontSize: 9.5),
                  ),
                ],
                const SizedBox(height: 16),
                SecondaryButton(
                  label: t('Search with Semantic AI', 'Cari dengan AI Semantik', lang),
                  icon: Icons.auto_awesome_rounded,
                  onTap: () {
                    setState(() => _mode = 'semantic');
                    _run();
                  },
                ),
              ],
            ),
          ),
        );
      }
      return SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(16, 8, 16, 24),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const SizedBox(height: 6),
            SectionLabel(icon: Icons.lightbulb_outline, text: t('TRY A THEME', 'COBA SEBUAH TEMA')),
            const SizedBox(height: 12),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                for (final s in (lang == 'id'
                    ? ['niat dan amal', 'berbakti kepada orang tua', 'hukum riba', 'sabar dalam musibah', 'keutamaan ilmu']
                    : ['intention and deeds', 'kindness to parents', 'prohibition of riba', 'patience in hardship', 'virtue of knowledge']))
                  GestureDetector(
                    onTap: () {
                      _controller.text = s;
                      _run();
                    },
                    child: Container(
                      padding: const EdgeInsets.symmetric(horizontal: 13, vertical: 9),
                      decoration: BoxDecoration(color: p.surfaceLow, borderRadius: BorderRadius.circular(999), border: Border.all(color: p.border)),
                      child: Text(s, style: HText.bodySm.copyWith(color: p.textSecondary, fontSize: 11.5)),
                    ),
                  ),
              ],
            ),
            const SizedBox(height: 26),
            CardSurface(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  SectionLabel(icon: Icons.auto_awesome_outlined, text: t('HOW IT SEARCHES', 'CARA PENCARIANNYA')),
                  const SizedBox(height: 10),
                  Text(
                    t(
                      'Keyword mode matches your words against the hadith archive. AI semantic mode matches meaning instead, so an Indonesian or English question reaches the Arabic text. Offline mode scans only collections you have downloaded.',
                      'Mode kata kunci mencocokkan kata Anda pada arsip hadis. Mode AI semantik mencocokkan makna, sehingga pertanyaan berbahasa Indonesia atau Inggris menjangkau teks Arab. Mode luring hanya memindai kitab yang sudah diunduh.',
                      lang,
                    ),
                    style: HText.bodySm.copyWith(color: p.textMuted, height: 1.55),
                  ),
                ],
              ),
            ),
          ],
        ),
      );
    }
    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 0, 16, 8),
          child: Row(
            children: [
              Text(
                // Show the index's real total when it reports one, so "20 hasil"
                // is never a page length passed off as the whole answer.
                _total != null
                    ? '${formatNumber(_results.length)} ${t('of', 'dari', lang)} ${formatNumber(_total!)} ${t('results', 'hasil', lang)}'
                    : '${_results.length} ${_results.length == 1 ? t('result', 'hasil', lang) : t('results', 'hasil', lang)}',
                style: HText.labelSm.copyWith(color: p.textSecondary, fontSize: 10),
              ),
              const SizedBox(width: 8),
              if (_hydrating) const SizedBox(width: 11, height: 11, child: CircularProgressIndicator(strokeWidth: 1.8)),
              const Spacer(),
              Flexible(child: Text(_engine, style: HText.labelSm.copyWith(color: p.textMuted, fontSize: 8.5), overflow: TextOverflow.ellipsis)),
            ],
          ),
        ),
        Expanded(
          child: ListView.builder(
            padding: const EdgeInsets.fromLTRB(16, 0, 16, 26),
            itemCount: _narrators.length + _results.length + (_hasMore ? 1 : 0),
            itemBuilder: (context, i) {
              if (i < _narrators.length) {
                return Padding(
                  padding: const EdgeInsets.only(bottom: 11),
                  child: _narratorCard(context, _narrators[i], lang),
                );
              }
              final ri = i - _narrators.length;
              if (ri == _results.length) {
                return Padding(
                  padding: const EdgeInsets.only(top: 4, bottom: 12),
                  child: Center(
                    child: _loadingMore
                        ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2))
                        : SecondaryButton(
                            label: t('Load more results', 'Muat hasil lain', lang),
                            icon: Icons.expand_more_rounded,
                            onTap: _loadMore,
                          ),
                  ),
                );
              }
              return Padding(
                padding: const EdgeInsets.only(bottom: 11),
                child: _hit(context, _results[ri], lang),
              );
            },
          ),
        ),
      ],
    );
  }

  Widget _narratorCard(BuildContext context, Rawi rawi, String lang) {
    final p = context.p;
    final name = rawi.name(lang).isNotEmpty ? rawi.name(lang) : rawi.nameEn;
    final meta = [
      if (rawi.counts > 0) '${formatNumber(rawi.counts)} ${t('hadiths', 'hadis', lang)}',
      if (rawi.deathAh.isNotEmpty) '${t('d.', 'w.')} ${rawi.deathYear}',
      if (rawi.residence.isNotEmpty && rawi.residence != '-') rawi.residence,
    ].join('  ·  ');
    return CardSurface(
      onTap: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => ScholarPage(rawi: rawi))),
      padding: const EdgeInsets.fromLTRB(15, 12, 15, 12),
      child: Row(
        children: [
          Container(
            width: 34,
            height: 34,
            decoration: BoxDecoration(color: p.surfaceLow, shape: BoxShape.circle, border: Border.all(color: p.border)),
            alignment: Alignment.center,
            child: Text(rawi.initial, style: HText.label.copyWith(color: p.emerald, fontSize: 11)),
          ),
          const SizedBox(width: 11),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(name, style: HText.bodySm.copyWith(color: p.textPrimary, fontWeight: FontWeight.w600), maxLines: 1, overflow: TextOverflow.ellipsis),
                if (rawi.nameAr.isNotEmpty)
                  Directionality(
                    textDirection: TextDirection.rtl,
                    child: Text(rawi.nameAr, style: HText.bodySm.copyWith(color: p.textSecondary, fontSize: 12.5), maxLines: 1, overflow: TextOverflow.ellipsis),
                  ),
                if (meta.isNotEmpty) ...[
                  const SizedBox(height: 2),
                  Text(meta, style: HText.labelSm.copyWith(color: p.textMuted, fontSize: 9.5), maxLines: 1, overflow: TextOverflow.ellipsis),
                ],
              ],
            ),
          ),
          const SizedBox(width: 8),
          Text(t('Narrator', 'Perawi', lang), style: HText.labelSm.copyWith(color: p.emerald, fontSize: 10)),
        ],
      ),
    );
  }

  Widget _hit(BuildContext context, SearchHit hit, String lang) {
    final p = context.p;
    return CardSurface(
      onTap: () => Navigator.of(context).push(MaterialPageRoute(
        builder: (_) => HadithDetailPage(bookId: hit.bookId, number: hit.number, bookTitle: hit.bookName),
      )),
      padding: const EdgeInsets.fromLTRB(15, 13, 15, 12),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(child: MetaLine(text: '${hit.bookName.toUpperCase()}  •  #${hit.number}')),
              if (hit.grade.isNotEmpty) GradeBadge(label: hit.grade, tier: _tier(hit.grade), small: true),
            ],
          ),
          if (hit.arabic.isNotEmpty) ...[
            const SizedBox(height: 10),
            ArabicBlock(text: hit.arabic, size: 19, align: TextAlign.right),
          ],
          if (hit.translation.isNotEmpty) ...[
            const SizedBox(height: 10),
            Text(hit.translation, style: HText.bodySm.copyWith(color: p.textSecondary, height: 1.5), maxLines: 4, overflow: TextOverflow.ellipsis),
          ] else if (hit.arabic.isEmpty) ...[
            const SizedBox(height: 10),
            Text(t('Tap to open this narration.', 'Ketuk untuk membuka riwayat ini.', lang), style: HText.bodySm.copyWith(color: p.textMuted)),
          ],
        ],
      ),
    );
  }

  String _tier(String grade) {
    final g = grade.toLowerCase();
    if (g.contains('sahih') || g.contains('shahih')) return 'sahih';
    if (g.contains('hasan')) return 'hasan';
    if (g.contains('daif') || g.contains('dhaif')) return 'daif';
    return 'unknown';
  }

  Future<void> _pickBook() async {
    final p = context.p;
    final selected = await showModalBottomSheet<String>(
      context: context,
      backgroundColor: p.card,
      isScrollControlled: true,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(20))),
      builder: (ctx) => SafeArea(
        child: ConstrainedBox(
          constraints: BoxConstraints(maxHeight: MediaQuery.of(ctx).size.height * 0.7),
          child: ListView(
            shrinkWrap: true,
            padding: const EdgeInsets.fromLTRB(20, 16, 20, 12),
            children: [
              Text(t('Filter by collection', 'Saring menurut kitab', context.read<AppState>().lang), style: HText.h3.copyWith(color: p.textPrimary, fontSize: 16)),
              const SizedBox(height: 12),
              for (final entry in [<String, String>{'id': 'all', 'label': t('All collections', 'Semua kitab', context.read<AppState>().lang)}, ..._books.map((b) => {'id': b.id, 'label': b.title(context.read<AppState>().lang)})])
                Padding(
                  padding: const EdgeInsets.only(bottom: 7),
                  child: GestureDetector(
                    onTap: () => Navigator.pop(ctx, entry['id']),
                    child: Container(
                      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 11),
                      decoration: BoxDecoration(
                        color: _bookFilter == entry['id'] ? p.surfaceHigh : p.surfaceLow,
                        borderRadius: BorderRadius.circular(11),
                        border: Border.all(color: p.border),
                      ),
                      child: Row(
                        children: [
                          Expanded(child: Text(entry['label']!, style: HText.bodySm.copyWith(color: p.textPrimary))),
                          if (_bookFilter == entry['id']) Icon(Icons.check_rounded, size: 16, color: p.emerald),
                        ],
                      ),
                    ),
                  ),
                ),
            ],
          ),
        ),
      ),
    );
    if (selected != null) {
      setState(() => _bookFilter = selected);
      if (_results.isNotEmpty) _run();
    }
  }
}
