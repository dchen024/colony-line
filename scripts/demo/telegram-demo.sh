#!/usr/bin/env bash
# Colony Line demo driver: types each demo message into Telegram Web (in your Ardia
# browser) when you press Enter, so you control the pacing while recording.
#
#   1. In Ardia, open https://web.telegram.org/k/#@ffsc_colony_line_bot (signed in).
#   2. Optional: save a cat photo and pass it:  CAT_PHOTO=~/Downloads/cat.jpg ./scripts/demo/telegram-demo.sh
#   3. Run the script from the colony-line folder and press Enter to fire each step.
#
# Steps you do by hand on camera: paying the Whop checkout with the test card
# (4242 4242 4242 4242), and opening the LOGIN link.
set -euo pipefail

TAB_URL="https://web.telegram.org/k/#@ffsc_colony_line_bot"

say() { printf '\n\033[1;32m▶ %s\033[0m\n' "$1"; }
wait_enter() { printf '\033[2m  (Enter to send, s to skip)\033[0m '; read -r k; [[ "$k" != "s" ]]; }

send() {
  local text="$1"
  say "$text"
  if wait_enter; then
    ardia browse batch --bail >/dev/null <<B
fill "Message" "$text"
press Enter
B
  fi
}

click_button() {
  local name="$1"
  say "Click: $name"
  if wait_enter; then
    ardia browse find role button click --name "$name" >/dev/null 2>&1 || echo "  couldn't click it, tap it yourself"
  fi
}

send_photo() {
  local path="$1" caption="$2"
  say "Photo: $(basename "$path") with \"$caption\""
  if wait_enter; then
    ardia browse batch >/dev/null 2>&1 <<B || echo "  couldn't attach it, drag the photo in yourself"
find role button click --name "Attach"
upload 'input[type=file]' "$path"
B
    sleep 2
    ardia browse batch >/dev/null 2>&1 <<B || echo "  add the caption and press Send yourself"
fill "Add a caption..." "$caption"
press Enter
B
  fi
}

ardia browse open "$TAB_URL" --here >/dev/null 2>&1 || true

echo "Part 1: you're a member of the public (not signed in)."
send "/start"
send "Do you guys pick up stray cats?"
send "There are about 6 cats behind the bakery on 4th St in Santa Rosa. One mom has kittens, none look hurt, and someone feeds them around 6pm."
send "Can you fix my own cat? She also needs a dental cleaning. I'm in Petaluma."
if [[ -n "${CAT_PHOTO:-}" && -f "${CAT_PHOTO/#\~/$HOME}" ]]; then
  send_photo "${CAT_PHOTO/#\~/$HOME}" "Are these cats fixed?"
fi

echo; echo "Part 2: sign in by sharing your phone number (you become the admin)."
click_button "📱 Share my phone number"
say "If Telegram asks to confirm sharing your number, click OK / Share."
wait_enter || true

echo; echo "Part 3: you're signed in."
send "Can I book 2 cats for the clinic on Saturday Dec 19?"
send "Yes, hold them please."
say "Now open the Whop link and pay with 4242 4242 4242 4242 (any future date, any CVC). Wait for the ✅ message."
wait_enter || true
send "LOGIN"
say "Open the sign-in link: review queue and Live ops."
