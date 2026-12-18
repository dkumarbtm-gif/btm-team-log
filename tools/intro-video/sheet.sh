#!/bin/sh
# sheet.sh <clip.mp4> <every-seconds> <cols>x<rows> <out.jpg> : a contact sheet of a clip
F="$(dirname "$0")/node_modules/@ffmpeg-installer/darwin-arm64/ffmpeg"
"$F" -y -loglevel error -i "$1" -vf "fps=1/$2,scale=640:-1,tile=$3" -frames:v 1 -q:v 3 "$4"
