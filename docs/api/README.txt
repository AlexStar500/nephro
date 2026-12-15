NEPHRO STUDIO — API
====================

Сайт (GitHub Pages): https://alexstar500.github.io/nephro/
Базовый URL статических GET-ресурсов: https://alexstar500.github.io/nephro/api/

GitHub Pages — статический хостинг, поэтому здесь доступны только GET-файлы:
  curl https://alexstar500.github.io/nephro/api/health.json
  curl https://alexstar500.github.io/nephro/api/catalog.json
  curl https://alexstar500.github.io/nephro/api/ascl/prompt.txt
  curl https://alexstar500.github.io/nephro/api/ascl/examples/heart.asc
  curl -o demo.png https://alexstar500.github.io/nephro/api/image/demo.png
  curl -o knot.gltf https://alexstar500.github.io/nephro/api/samples/torus_knot.gltf

Все POST-операции (компиляция ASCL, декодирование картинок, сглаживание, 3D,
генерация текста, утилиты, чат) выполняет локальный/свой REST-сервер из этого же репозитория:

  python main.py serve --port 8765
  curl http://localhost:8765/api/health
  curl -X POST --data-binary @code.asc 'http://localhost:8765/api/ascl/compile?format=png' -o out.png
  curl -X POST --data-binary @photo.png 'http://localhost:8765/api/ascl/decode?form=custom&max_colors=12'

Полный список эндпоинтов: /api/index.json, /api/catalog.json и страница /#api на сайте.
