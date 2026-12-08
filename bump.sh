#!/bin/bash
# 배포 번호를 하나 올리고, 모든 스크립트·CSS 주소에 같은 번호(?v=)를 붙여 브라우저가 옛 파일을 쓰지 않게 한다.
set -e
cd "$(dirname "$0")"
cur=$(grep -o 'class="ver"[^>]*>V[0-9]*' index.html | grep -o '[0-9]*$')
next=$(printf '%03d' $((10#$cur + 1)))
sed -i -E "s#(class=\"ver\"[^>]*>)V[0-9]+#\1V$next#; s#(title=\"업데이트 확인용 버전 \()[0-9-]+#\1$(date +%F)#" index.html
sed -i -E "s#(<script src=\"[A-Za-z0-9_./-]+\.js)(\?v=[0-9]+)?\"#\1?v=$((10#$next))\"#; s#(<link rel=\"stylesheet\" href=\"side\.css)(\?v=[0-9]+)?\"#\1?v=$((10#$next))\"#" index.html
echo "V$next"
