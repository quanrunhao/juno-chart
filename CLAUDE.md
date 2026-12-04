# Juno Chart

Personal BTC/ETH (Bybit USDT perpetual) chart site, hosted on GitHub Pages from `index.html`.

- All user-visible UI text must be in **Korean** (labels, buttons, tooltips, hints, error messages). Add Korean text for any new feature. The brand name "Juno Chart" and indicator abbreviations (SMA, EMA, VWMA, HMA, ...) stay in English.
- Static site, no build step; pushing to `main` deploys it. Files: `index.html` (core: charts, drawings, indicators, templates; exposes `window.Juno`), `indicators.js` (extra indicator math + definitions, `window.JunoInd`), `side.css`, `side.js` (right dock + icon rail, `Juno.side.register`), and feature modules `watch.js` (ticker list, shared ticker store `Juno.T`), `book.js`, `screener.js`, `alerts.js`, `tree.js`, `bar.js`, `layers.js` (지표·그림 레이어 탭), `sync.js` (설정 내보내기/가져오기), `custom.js` (내 지표: 사용자 JS 코드로 지표 만들기, 알림 연동), `news.js` (뉴스 RSS 탭), `econ.js` (경제지표 일정 + 차트 세로선), `journal.js` (매매 기록: 차트 캡처 + 날짜별 메모, 이미지는 IndexedDB), `okx.js` (OKX 내 포지션 읽기 전용: 키는 localStorage `juno.okx`, 백업 제외, 매매 기능 없음), `links.js` (빠른 링크 버튼 모음), `insight.js` (인사이트 화면 틀: Juno.insight.register), `sectors.js` (섹터 흐름, data/sectors.json), `dominance.js` (도미넌스, 트레이딩뷰 위젯 iframe), `fear.js` (코인 공포·탐욕 포함, VIX·버핏지수, data/fear.json, scripts/fetch_fear.py), `settings.js` (트레이딩뷰식 설정 창: 지표·그림·차트, `Juno.SD`).
- All data comes from Bybit's public API (REST + WebSocket); calls go through `Juno.Api` (queued, cached, retries on rate limits). Never fire raw `fetch` loops at Bybit.
- Always reply to the owner in Korean, in a short, plain style.
