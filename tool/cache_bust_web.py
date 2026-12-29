"""Cache-bust the Flutter web build.

GitHub Pages serves /app/*.js with `Cache-Control: max-age=14400`, so a browser
that loaded the previous build keeps serving it from disk cache for up to four
hours after a deploy. The page URL never changes, so the cached copy wins and
the new code is invisible until the user hard-refreshes.

Fix: name the entrypoints after their own content hash. The HTML and the
bootstrap are tiny (max-age 600 / 14400 but they are re-validated against the
new file) and the entrypoint query string makes the cached copy a different
URL, so the browser must fetch the new bundle.
"""
import hashlib
import os
import re
import sys

BUILD = sys.argv[1] if len(sys.argv) > 1 else 'build/web'


def sha(path):
    return hashlib.sha256(open(path, 'rb').read()).hexdigest()[:10]


def main():
    main_js = os.path.join(BUILD, 'main.dart.js')
    boot = os.path.join(BUILD, 'flutter_bootstrap.js')
    index = os.path.join(BUILD, 'index.html')
    for p in (main_js, boot, index):
        if not os.path.exists(p):
            raise SystemExit(f'missing {p}')

    h = sha(main_js)
    q = f'main.dart.js?v={h}'

    b = open(boot, encoding='utf-8').read()
    n1 = b.count('"main.dart.js"')
    b = b.replace('"main.dart.js"', f'"{q}"')
    open(boot, 'w', encoding='utf-8', newline='\n').write(b)

    i = open(index, encoding='utf-8').read()
    n2 = i.count('flutter_bootstrap.js')
    i = re.sub(r'flutter_bootstrap\.js(\?v=[0-9a-f]+)?', f'flutter_bootstrap.js?v={h}', i)
    open(index, 'w', encoding='utf-8', newline='\n').write(i)

    print(f'entrypoint {q}')
    print(f'bootstrap rewrites {n1}, html rewrites {n2}')


if __name__ == '__main__':
    main()
