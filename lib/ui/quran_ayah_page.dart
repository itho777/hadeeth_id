import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:http/http.dart' as http;

import '../theme.dart';

/// One Qur'anic ayah, read straight from the tafseer.id public data tree.
///
/// Razi cites `https://tafseer.id/#sura/<s>/verse/<a>` inside hadith answers.
/// A hadith app has no Qur'an screen, so that link used to leave the app and
/// cold-boot a browser. This page is the in-app landing: same tab, same stack,
/// back returns to Razi.
class QuranAyahPage extends StatefulWidget {
  const QuranAyahPage({super.key, required this.surah, required this.ayah});

  final int surah;
  final int ayah;

  @override
  State<QuranAyahPage> createState() => _QuranAyahPageState();
}

class _QuranAyahPageState extends State<QuranAyahPage> {
  static const _base = 'https://data.tafseer.id/v1';

  String? _arabic;
  String? _translation;
  String? _error;
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    final key = '${widget.surah}:${widget.ayah}';
    final surah = widget.surah.toString().padLeft(3, '0');
    try {
      final results = await Future.wait([
        http.get(Uri.parse('$_base/quran_arabic/$surah.json')).timeout(const Duration(seconds: 20)),
        http.get(Uri.parse('$_base/translations/id.kemenag/$surah.json')).timeout(const Duration(seconds: 20)),
      ]);
      final arabic = jsonDecode(utf8.decode(results[0].bodyBytes)) as Map<String, dynamic>;
      final trans = jsonDecode(utf8.decode(results[1].bodyBytes)) as Map<String, dynamic>;
      if (!mounted) return;
      setState(() {
        _arabic = arabic[key] as String?;
        _translation = trans[key] as String?;
        _loading = false;
        if (_arabic == null) _error = 'Ayat tidak ditemukan.';
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _error = 'Gagal memuat ayat. Periksa koneksi.';
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final isEn = Localizations.localeOf(context).languageCode == 'en';
    return Scaffold(
      backgroundColor: Brand.manuscript,
      appBar: AppBar(
        backgroundColor: Brand.paperLow,
        title: Text(isEn ? 'Qur\'an ${widget.surah}:${widget.ayah}' : 'Al-Qur\'an ${widget.surah}:${widget.ayah}'),
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : _error != null
              ? Center(
                  child: Padding(
                    padding: const EdgeInsets.all(24),
                    child: Text(_error!, style: TextStyle(color: Brand.daif)),
                  ),
                )
              : ListView(
                  padding: const EdgeInsets.all(20),
                  children: [
                    Directionality(
                      textDirection: TextDirection.rtl,
                      child: Text(
                        _arabic ?? '',
                        style: const TextStyle(
                          fontFamily: 'Amiri',
                          fontSize: 26,
                          height: 1.9,
                          color: Brand.textLight,
                        ),
                      ),
                    ),
                    const SizedBox(height: 20),
                    Text(
                      _translation ?? '',
                      style: const TextStyle(fontSize: 15, height: 1.6, color: Brand.textLight),
                    ),
                  ],
                ),
    );
  }
}
