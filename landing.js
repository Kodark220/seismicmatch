const startFormEl = document.getElementById("startForm");
const usernameInputEl = document.getElementById("usernameInput");
const playerNameKey = "seismic-privacy-player";

const saved = localStorage.getItem(playerNameKey);
if (saved) {
  usernameInputEl.value = saved;
}

startFormEl.addEventListener("submit", (event) => {
  event.preventDefault();
  const username = usernameInputEl.value.trim().slice(0, 20) || "Player";
  localStorage.setItem(playerNameKey, username);
  window.location.href = `game.html?username=${encodeURIComponent(username)}`;
});
