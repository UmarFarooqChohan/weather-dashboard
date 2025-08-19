const API_KEY = "6c4856b14f260c1097abdfe06a18377d";
const grid = document.getElementById("grid");
const cityInput = document.getElementById("cityInput");
const addBtn = document.getElementById("addBtn");
const clearBtn = document.getElementById("clearBtn");
const unitToggle = document.getElementById("unitToggle");
const themeToggle = document.getElementById("themeToggle");
const locBtn = document.getElementById("locBtn");
const toast = document.getElementById("toast");

let unit = localStorage.getItem("unit") || "metric"; // metric or imperial
let theme = localStorage.getItem("theme") || "dark";
let favorites = JSON.parse(localStorage.getItem("favorites") || "[]");

// Apply theme
document.documentElement.setAttribute("data-theme", theme);

// Show toast
function showToast(msg) {
  toast.textContent = msg;
  toast.classList.add("show");
  setTimeout(() => toast.classList.remove("show"), 2500);
}

// Fetch current + forecast data
async function fetchWeather(city) {
  try {
    const res = await fetch(
      `https://api.openweathermap.org/data/2.5/weather?q=${city}&appid=${API_KEY}&units=${unit}`
    );
    if (!res.ok) throw new Error("City not found");
    const data = await res.json();

    const forecastRes = await fetch(
      `https://api.openweathermap.org/data/2.5/forecast?q=${city}&appid=${API_KEY}&units=${unit}`
    );
    const forecast = await forecastRes.json();

    // Cache last known weather
    localStorage.setItem(`weather-${city}`, JSON.stringify({ data, forecast }));

    renderCard(city, data, forecast);
  } catch (e) {
    // Offline mode: load from cache
    const cached = localStorage.getItem(`weather-${city}`);
    if (cached) {
      const { data, forecast } = JSON.parse(cached);
      renderCard(city, data, forecast);
      showToast("Showing cached data (offline)");
    } else {
      showToast("Error: " + e.message);
    }
  }
}

function renderCard(city, data, forecast) {
  const existing = document.getElementById(`card-${city}`);
  if (existing) existing.remove();

  const card = document.createElement("div");
  card.className = "card";
  card.id = `card-${city}`;

  const tempUnit = unit === "metric" ? "°C" : "°F";
  const icon = data.weather[0].icon;

  // Weather condition for background
  updateBackground(data.weather[0].main.toLowerCase());

  card.innerHTML = `
    <div class="card-header">
      <div class="card-title">${data.name}, ${data.sys.country}</div>
      <div class="favorite" data-city="${city}">${favorites.includes(city) ? "⭐" : "☆"}</div>
    </div>
    <div class="card-temp">${Math.round(data.main.temp)}${tempUnit}</div>
    <img src="https://openweathermap.org/img/wn/${icon}@2x.png" alt="">
    <canvas class="chart"></canvas>
    <div class="forecast"></div>
  `;

  grid.appendChild(card);

  // Forecast chart (next 6 slots ~ 18h)
  const temps = forecast.list.slice(0, 6).map(f => f.main.temp);
  const labels = forecast.list.slice(0, 6).map(f => f.dt_txt.split(" ")[1].slice(0,5));

  const ctx = card.querySelector("canvas").getContext("2d");
  new Chart(ctx, {
    type: "line",
    data: {
      labels,
      datasets: [{
        label: "Temp",
        data: temps,
        borderColor: "#60a5fa",
        backgroundColor: "rgba(96,165,250,0.2)",
        fill: true,
        tension: 0.3
      }]
    },
    options: {
      plugins: { legend: { display: false } },
      scales: { x: { ticks: { color: "var(--text)" } }, y: { ticks: { color: "var(--text)" } } }
    }
  });

  // Build 3-day forecast summary
  const daily = {};
  forecast.list.forEach(f => {
    const day = f.dt_txt.split(" ")[0]; // yyyy-mm-dd
    if (!daily[day]) daily[day] = [];
    daily[day].push(f);
  });

  const days = Object.keys(daily).slice(0, 3);
  const forecastDiv = card.querySelector(".forecast");
  forecastDiv.className = "forecast-grid";

  days.forEach(day => {
    const arr = daily[day];
    const min = Math.min(...arr.map(f => f.main.temp_min));
    const max = Math.max(...arr.map(f => f.main.temp_max));
    const icon = arr[4] ? arr[4].weather[0].icon : arr[0].weather[0].icon; // midday or fallback
    const date = new Date(day);
    const weekday = date.toLocaleDateString(undefined, { weekday: "short" });

    const div = document.createElement("div");
    div.className = "forecast-day";
    div.innerHTML = `
      <div class="forecast-date">${weekday}</div>
      <img src="https://openweathermap.org/img/wn/${icon}.png" alt="">
      <div class="forecast-temp">${Math.round(min)}${tempUnit} / ${Math.round(max)}${tempUnit}</div>
    `;
    forecastDiv.appendChild(div);
  });

  // Favorite toggle
  card.querySelector(".favorite").addEventListener("click", (e) => {
    if (favorites.includes(city)) {
      favorites = favorites.filter(c => c !== city);
      e.target.textContent = "☆";
      showToast(`${city} removed from favorites`);
    } else {
      favorites.push(city);
      e.target.textContent = "⭐";
      showToast(`${city} added to favorites`);
    }
    localStorage.setItem("favorites", JSON.stringify(favorites));
  });
}


// Background changer
function updateBackground(condition) {
  document.body.className = "";
  if (condition.includes("sun")) document.body.classList.add("sunny");
  else if (condition.includes("rain")) document.body.classList.add("rainy");
  else if (condition.includes("cloud")) document.body.classList.add("cloudy");
  else if (condition.includes("snow")) document.body.classList.add("snowy");
}

// Init
favorites.forEach(c => fetchWeather(c));

// Events
addBtn.addEventListener("click", () => {
  const city = cityInput.value.trim();
  if (!city) return;
  fetchWeather(city);
  cityInput.value = "";
});

clearBtn.addEventListener("click", () => {
  grid.innerHTML = "";
  favorites = [];
  localStorage.removeItem("favorites");
  showToast("Cleared all cities");
});

// Unit toggle
unitToggle.addEventListener("click", () => {
  unit = unit === "metric" ? "imperial" : "metric";
  localStorage.setItem("unit", unit);
  grid.innerHTML = "";
  favorites.forEach(c => fetchWeather(c));
  showToast("Switched units");
});

// Theme toggle
themeToggle.addEventListener("click", () => {
  theme = theme === "dark" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", theme);
  localStorage.setItem("theme", theme);
});

// Location button
locBtn.addEventListener("click", () => {
  if (navigator.geolocation) {
    navigator.geolocation.getCurrentPosition(async (pos) => {
      const { latitude, longitude } = pos.coords;
      const res = await fetch(
        `https://api.openweathermap.org/data/2.5/weather?lat=${latitude}&lon=${longitude}&appid=${API_KEY}&units=${unit}`
      );
      const data = await res.json();
      fetchWeather(data.name);
    });
  } else {
    showToast("Geolocation not supported");
  }
});
