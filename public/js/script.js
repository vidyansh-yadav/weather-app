// script.js - COMPLETELY FIXED VERSION
class WeatherApp {
    constructor() {
        this.currentWeather = null;
        this.forecastData = null;
        this.airQualityData = null;
        this.user = null;
        this.favoriteCities = [];
        this.unit = 'metric';
        this.tempChart = null;
        this.humidityChart = null;
        this.historyChart = null;
        this.isDarkTheme = false;
        
        this.initializeApp();
    }

    async initializeApp() {
        console.log('Initializing Weather App...');
        
        // Check authentication first
        await this.checkAuthentication();
        
        // Setup all event listeners
        this.setupEventListeners();
        
        // Load user preferences
        await this.loadUserPreferences();
        
        // Initialize charts
        this.initializeCharts();
        
        // Update date/time and set interval
        this.updateDateTime();
        setInterval(() => this.updateDateTime(), 60000);
        
        // Load initial weather data
        await this.loadInitialWeather();
        
        // Load dashboard stats if user is logged in
        if (this.user) {
            await this.loadDashboardStats();
        }
        
        console.log('Weather App initialized successfully!');
    }

    async checkAuthentication() {
        try {
            const response = await fetch('/api/auth/check');
            const data = await response.json();
            
            if (data.authenticated && data.user) {
                this.user = data.user;
                this.updateUserInterface();
                this.showNotification('Welcome back, ' + this.user.username + '!', 'success');
            }
        } catch (error) {
            console.log('User not authenticated:', error.message);
        }
    }

    setupEventListeners() {
        console.log('Setting up event listeners...');
        
        // Search functionality
        const searchBtn = document.getElementById('searchBtn');
        const cityInput = document.getElementById('cityInput');
        
        if (searchBtn) {
            searchBtn.addEventListener('click', () => this.handleSearch());
        }
        
        if (cityInput) {
            cityInput.addEventListener('keypress', (e) => {
                if (e.key === 'Enter') this.handleSearch();
            });
        }

        // Unit toggle
        const unitToggle = document.getElementById('unitToggle');
        if (unitToggle) {
            unitToggle.addEventListener('change', (e) => {
                this.unit = e.target.checked ? 'imperial' : 'metric';
                this.updateWeatherDisplay();
                this.updateUserPreferences();
            });
        }

        // Location button
        const locationBtn = document.getElementById('locationBtn');
        if (locationBtn) {
            locationBtn.addEventListener('click', () => this.getUserLocation());
        }

        // Theme toggle
        const themeToggle = document.getElementById('themeToggle');
        if (themeToggle) {
            this.isDarkTheme = localStorage.getItem('darkTheme') === 'true';
            themeToggle.checked = this.isDarkTheme;
            this.toggleTheme(this.isDarkTheme);
            
            themeToggle.addEventListener('change', (e) => {
                this.toggleTheme(e.target.checked);
                this.updateUserPreferences();
            });
        }

        // Notification toggle
        const notificationToggle = document.getElementById('notificationToggle');
        if (notificationToggle) {
            notificationToggle.addEventListener('change', () => {
                this.updateUserPreferences();
            });
        }
        
        // Initialize modal functionality
        this.initializeModals();
        
        console.log('Event listeners setup complete');
    }

    initializeModals() {
        // Close modal when clicking X
        document.querySelectorAll('.close').forEach(closeBtn => {
            closeBtn.addEventListener('click', function() {
                const modal = this.closest('.modal');
                if (modal) modal.style.display = 'none';
            });
        });
        
        // Close modal when clicking outside
        window.addEventListener('click', (event) => {
            if (event.target.classList.contains('modal')) {
                event.target.style.display = 'none';
            }
        });
    }

    toggleTheme(isDark) {
        this.isDarkTheme = isDark;
        localStorage.setItem('darkTheme', isDark);
        
        if (isDark) {
            document.body.classList.add('dark-theme');
            document.body.style.backgroundColor = '#1a1a2e';
            document.body.style.backgroundImage = 'linear-gradient(135deg, #0f3460 0%, #1a1a2e 100%)';
        } else {
            document.body.classList.remove('dark-theme');
            document.body.style.backgroundColor = '';
            document.body.style.backgroundImage = 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)';
        }
    }

    async handleSearch() {
        const cityInput = document.getElementById('cityInput');
        const city = cityInput.value.trim();
        
        if (!city) {
            this.showNotification('Please enter a city name', 'warning');
            cityInput.focus();
            return;
        }
        
        await this.getWeatherByCity(city);
        cityInput.value = '';
        
        if (this.user) {
            await this.addToSearchHistory(city);
        }
    }

    async getWeatherByCity(city) {
        this.showLoading();
        
        try {
            console.log(`Fetching weather for: ${city}`);
            
            const [currentResponse, forecastResponse] = await Promise.all([
                fetch(`/api/weather/current?city=${encodeURIComponent(city)}`),
                fetch(`/api/weather/forecast?city=${encodeURIComponent(city)}`)
            ]);

            if (!currentResponse.ok) {
                const errorData = await currentResponse.json();
                throw new Error(errorData.details || 'Failed to fetch current weather');
            }
            
            if (!forecastResponse.ok) {
                const errorData = await forecastResponse.json();
                throw new Error(errorData.details || 'Failed to fetch forecast');
            }

            this.currentWeather = await currentResponse.json();
            this.forecastData = await forecastResponse.json();
            
            console.log('Weather data received:', this.currentWeather.name);
            
            if (this.currentWeather.coord) {
                await this.getAirQuality(
                    this.currentWeather.coord.lat, 
                    this.currentWeather.coord.lon
                );
            }
            
            this.updateWeatherDisplay();
            this.updateForecastDisplay();
            this.updateMap();
            this.updateCharts();
            this.checkForAlerts();
            
            this.showNotification(`Weather data for ${this.currentWeather.name} updated!`, 'success');
            
        } catch (error) {
            console.error('Error fetching weather:', error);
            this.showNotification(error.message || 'Failed to fetch weather data. Please try again.', 'error');
            this.useMockData(city);
        } finally {
            this.hideLoading();
        }
    }

    async getWeatherByCoords(lat, lon) {
        this.showLoading();
        
        try {
            const [currentResponse, forecastResponse] = await Promise.all([
                fetch(`/api/weather/current?lat=${lat}&lon=${lon}`),
                fetch(`/api/weather/forecast?lat=${lat}&lon=${lon}`)
            ]);

            this.currentWeather = await currentResponse.json();
            this.forecastData = await forecastResponse.json();

            await this.getAirQuality(lat, lon);
            
            this.updateWeatherDisplay();
            this.updateForecastDisplay();
            this.updateMap();
            this.updateCharts();
            this.checkForAlerts();
            
            this.showNotification(`Weather data for your location updated!`, 'success');
            
        } catch (error) {
            console.error('Error fetching weather by coordinates:', error);
            this.showNotification('Failed to fetch weather for your location', 'error');
        } finally {
            this.hideLoading();
        }
    }

    async getAirQuality(lat, lon) {
        try {
            const response = await fetch(`/api/weather/air-quality?lat=${lat}&lon=${lon}`);
            this.airQualityData = await response.json();
            this.updateAirQualityDisplay();
        } catch (error) {
            console.error('Error fetching air quality:', error);
            this.airQualityData = {
                aqi: 2,
                level: 'Fair',
                components: {
                    co: 250.5,
                    pm2_5: 12.5,
                    pm10: 25.8
                }
            };
            this.updateAirQualityDisplay();
        }
    }

    updateWeatherDisplay() {
        if (!this.currentWeather) return;

        console.log('Updating weather display...');
        
        const temp = this.unit === 'metric' 
            ? `${Math.round(this.currentWeather.main.temp)}°C`
            : `${Math.round(this.currentWeather.main.temp * 9/5 + 32)}°F`;

        const feelsLike = this.unit === 'metric'
            ? `${Math.round(this.currentWeather.main.feels_like)}°C`
            : `${Math.round(this.currentWeather.main.feels_like * 9/5 + 32)}°F`;

        const windSpeed = this.unit === 'metric'
            ? `${Math.round(this.currentWeather.wind.speed * 3.6)} km/h`
            : `${Math.round(this.currentWeather.wind.speed)} mph`;

        const cityNameElement = document.getElementById('cityName');
        const temperatureElement = document.getElementById('temperature');
        const weatherDescriptionElement = document.getElementById('weatherDescription');
        const weatherIconElement = document.getElementById('weatherIcon');
        
        if (cityNameElement) {
            cityNameElement.textContent = `${this.currentWeather.name}, ${this.currentWeather.sys?.country || ''}`;
        }
        
        if (temperatureElement) {
            temperatureElement.textContent = temp;
        }
        
        if (weatherDescriptionElement) {
            const description = this.currentWeather.weather[0].description;
            weatherDescriptionElement.textContent = 
                description.charAt(0).toUpperCase() + description.slice(1);
        }
        
        if (weatherIconElement) {
            const iconCode = this.currentWeather.weather[0].icon;
            weatherIconElement.innerHTML = 
                `<img src="https://openweathermap.org/img/wn/${iconCode}@4x.png" 
                      alt="${this.currentWeather.weather[0].description}"
                      class="weather-icon-img">`;
        }

        this.updateElement('humidity', `${this.currentWeather.main.humidity}%`);
        this.updateElement('windSpeed', windSpeed);
        this.updateElement('pressure', `${this.currentWeather.main.pressure} hPa`);
        this.updateElement('feelsLike', feelsLike);
        
        if (this.currentWeather.visibility) {
            const visibility = this.unit === 'metric'
                ? `${(this.currentWeather.visibility / 1000).toFixed(1)} km`
                : `${(this.currentWeather.visibility / 1609.34).toFixed(1)} miles`;
            this.updateElement('visibility', visibility);
        }

        this.updateAdditionalMetrics();
        this.updateFavoriteButton();
        
        console.log('Weather display updated');
    }

    updateElement(id, value) {
        const element = document.getElementById(id);
        if (element) {
            element.textContent = value;
        }
    }

    updateAdditionalMetrics() {
        if (!this.currentWeather) return;
        
        if (this.currentWeather.sys?.sunrise) {
            const sunriseTime = new Date(this.currentWeather.sys.sunrise * 1000);
            this.updateElement('sunrise', sunriseTime.toLocaleTimeString([], {
                hour: '2-digit', 
                minute: '2-digit'
            }));
        }
        
        if (this.currentWeather.sys?.sunset) {
            const sunsetTime = new Date(this.currentWeather.sys.sunset * 1000);
            this.updateElement('sunset', sunsetTime.toLocaleTimeString([], {
                hour: '2-digit', 
                minute: '2-digit'
            }));
        }

        const now = new Date();
        const hour = now.getHours();
        const cloudiness = this.currentWeather.clouds?.all || 0;
        
        let uvIndex = 5;
        
        if (hour >= 10 && hour <= 16) {
            uvIndex = 8 - (cloudiness / 25);
        } else if (hour >= 7 && hour <= 9 || hour >= 17 && hour <= 19) {
            uvIndex = 4 - (cloudiness / 50);
        } else {
            uvIndex = 0;
        }
        
        uvIndex = Math.max(0, Math.min(11, Math.round(uvIndex)));
        this.updateElement('uvIndex', uvIndex);

        const weatherMain = this.currentWeather.weather[0].main;
        let rainChance = 10;
        
        if (weatherMain === 'Rain' || weatherMain === 'Thunderstorm') {
            rainChance = 80;
        } else if (weatherMain === 'Drizzle') {
            rainChance = 50;
        } else if (this.currentWeather.clouds?.all > 70) {
            rainChance = 30;
        } else if (this.currentWeather.clouds?.all > 40) {
            rainChance = 20;
        }
        
        this.updateElement('rainChance', `${rainChance}%`);
    }

    updateAirQualityDisplay() {
        if (!this.airQualityData) return;
        
        const aqiElement = document.getElementById('airQuality');
        if (aqiElement) {
            aqiElement.textContent = this.airQualityData.level || 'N/A';
        }
    }

    updateForecastDisplay() {
        if (!this.forecastData || !this.forecastData.daily) return;
        
        const forecastContainer = document.getElementById('forecastContainer');
        if (!forecastContainer) return;
        
        forecastContainer.innerHTML = '';
        
        this.forecastData.daily.forEach((day, index) => {
            const temp = this.unit === 'metric'
                ? `${day.temp_min}°/${day.temp_max}°`
                : `${Math.round(day.temp_min * 9/5 + 32)}°/${Math.round(day.temp_max * 9/5 + 32)}°`;

            const forecastDay = document.createElement('div');
            forecastDay.className = 'forecast-day';
            forecastDay.innerHTML = `
                <div class="forecast-day-name">${index === 0 ? 'Today' : day.day}</div>
                <img src="https://openweathermap.org/img/wn/${day.icon}@2x.png" 
                     alt="${day.description}"
                     class="forecast-icon">
                <div class="forecast-temp">${temp}</div>
                <div class="forecast-desc">${day.description}</div>
                <div class="forecast-humidity">💧 ${day.humidity}%</div>
                <div class="forecast-wind">💨 ${day.wind_speed} km/h</div>
            `;
            
            forecastContainer.appendChild(forecastDay);
        });
        
        console.log('Forecast display updated');
    }

    updateDateTime() {
        const now = new Date();
        
        const dateOptions = {
            weekday: 'long',
            year: 'numeric',
            month: 'long',
            day: 'numeric'
        };
        
        const timeOptions = {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            hour12: true
        };
        
        const dateElement = document.getElementById('currentDate');
        const timeElement = document.getElementById('currentTime');
        
        if (dateElement) {
            dateElement.textContent = now.toLocaleDateString('en-US', dateOptions);
        }
        
        if (timeElement) {
            timeElement.textContent = now.toLocaleTimeString('en-US', timeOptions);
        }
    }

    updateMap() {
        if (!this.currentWeather || !this.currentWeather.coord) return;
        
        const mapContainer = document.getElementById('mapContainer');
        if (!mapContainer) return;
        
        const { lat, lon } = this.currentWeather.coord;
        
        mapContainer.innerHTML = `
            <iframe 
                width="100%" 
                height="300" 
                frameborder="0" 
                scrolling="no" 
                marginheight="0" 
                marginwidth="0" 
                src="https://www.openstreetmap.org/export/embed.html?bbox=${lon-0.1},${lat-0.1},${lon+0.1},${lat+0.1}&layer=mapnik&marker=${lat},${lon}"
                style="border-radius: 15px; border: 2px solid rgba(255,255,255,0.2);"
                title="Location Map">
            </iframe>
            <div class="map-attribution">
                <small>© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors</small>
            </div>
        `;
    }

    initializeCharts() {
        console.log('Initializing charts...');
        
        const tempCtx = document.getElementById('temperatureChart');
        if (tempCtx && typeof Chart !== 'undefined') {
            this.tempChart = new Chart(tempCtx.getContext('2d'), {
                type: 'line',
                data: {
                    labels: ['6 AM', '9 AM', '12 PM', '3 PM', '6 PM', '9 PM'],
                    datasets: [{
                        label: 'Temperature (°C)',
                        data: [18, 22, 26, 28, 25, 21],
                        borderColor: '#3498db',
                        backgroundColor: 'rgba(52, 152, 219, 0.1)',
                        borderWidth: 3,
                        fill: true,
                        tension: 0.4
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                        legend: {
                            labels: { color: '#ecf0f1' }
                        }
                    },
                    scales: {
                        x: { ticks: { color: '#ecf0f1' } },
                        y: { ticks: { color: '#ecf0f1' } }
                    }
                }
            });
        }

        const humidityCtx = document.getElementById('humidityChart');
        if (humidityCtx && typeof Chart !== 'undefined') {
            this.humidityChart = new Chart(humidityCtx.getContext('2d'), {
                type: 'bar',
                data: {
                    labels: ['6 AM', '9 AM', '12 PM', '3 PM', '6 PM', '9 PM'],
                    datasets: [{
                        label: 'Humidity (%)',
                        data: [65, 60, 55, 50, 60, 70],
                        backgroundColor: '#2ecc71'
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    scales: {
                        y: { beginAtZero: true, max: 100 }
                    }
                }
            });
        }
        
        console.log('Charts initialized');
    }

    updateCharts() {
        if (!this.forecastData || !this.tempChart || !this.humidityChart) return;
        
        const hours = ['Now', '+3h', '+6h', '+9h', '+12h', '+15h'];
        const temps = [];
        const humidities = [];
        
        const forecastList = this.forecastData.list?.slice(0, 6) || [];
        
        forecastList.forEach(item => {
            temps.push(Math.round(item.main.temp));
            humidities.push(item.main.humidity);
        });
        
        if (this.tempChart && temps.length > 0) {
            this.tempChart.data.labels = hours.slice(0, temps.length);
            this.tempChart.data.datasets[0].data = temps;
            this.tempChart.update();
        }
        
        if (this.humidityChart && humidities.length > 0) {
            this.humidityChart.data.labels = hours.slice(0, humidities.length);
            this.humidityChart.data.datasets[0].data = humidities;
            this.humidityChart.update();
        }
    }

    getUserLocation() {
        if (!navigator.geolocation) {
            this.showNotification('Geolocation is not supported by your browser', 'error');
            return;
        }

        this.showNotification('Getting your location...', 'info');
        this.showLoading();
        
        navigator.geolocation.getCurrentPosition(
            async (position) => {
                const { latitude, longitude } = position.coords;
                await this.getWeatherByCoords(latitude, longitude);
                
                if (this.user) {
                    await this.saveUserLocation(latitude, longitude);
                }
                
                this.showNotification('Location found! Showing local weather.', 'success');
            },
            (error) => {
                console.error('Geolocation error:', error);
                let message = 'Unable to retrieve your location';
                
                switch(error.code) {
                    case error.PERMISSION_DENIED:
                        message = 'Location permission denied. Please enable location services.';
                        break;
                    case error.POSITION_UNAVAILABLE:
                        message = 'Location information unavailable.';
                        break;
                    case error.TIMEOUT:
                        message = 'Location request timed out.';
                        break;
                }
                
                this.showNotification(message, 'error');
                this.hideLoading();
                this.getWeatherByCity('New Delhi');
            },
            {
                enableHighAccuracy: true,
                timeout: 10000,
                maximumAge: 0
            }
        );
    }

    updateUserInterface() {
        const authLinks = document.getElementById('authLinks');
        const profileLinkText = document.getElementById('profileLinkText');
        
        if (this.user) {
            if (authLinks) authLinks.style.display = 'none';
            if (profileLinkText) profileLinkText.textContent = this.user.username;
            
            const profileLink = document.querySelector('a[href="/profile"]');
            if (profileLink) {
                profileLink.innerHTML = `<i class="fas fa-user"></i> ${this.user.username}`;
            }
        } else {
            if (authLinks) authLinks.style.display = 'flex';
            if (profileLinkText) profileLinkText.textContent = 'Profile';
        }
    }

    async loadUserPreferences() {
        if (!this.user) return;

        try {
            const response = await fetch('/api/user/profile');
            if (response.ok) {
                const userData = await response.json();
                this.favoriteCities = userData.preferences?.cities || [];
                this.unit = userData.preferences?.units || 'metric';
                
                const unitToggle = document.getElementById('unitToggle');
                const themeToggle = document.getElementById('themeToggle');
                const notificationToggle = document.getElementById('notificationToggle');
                
                if (unitToggle) unitToggle.checked = this.unit === 'imperial';
                if (themeToggle) {
                    themeToggle.checked = userData.preferences?.theme === 'dark';
                    this.toggleTheme(userData.preferences?.theme === 'dark');
                }
                if (notificationToggle) {
                    notificationToggle.checked = userData.preferences?.notifications || false;
                }
                
                this.updateFavoriteCitiesDisplay();
            }
        } catch (error) {
            console.error('Error loading preferences:', error);
        }
    }

    async updateUserPreferences() {
        if (!this.user) return;

        const preferences = {
            units: this.unit,
            theme: document.getElementById('themeToggle')?.checked ? 'dark' : 'light',
            notifications: document.getElementById('notificationToggle')?.checked || false,
            cities: this.favoriteCities
        };

        try {
            const response = await fetch('/api/user/preferences', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ preferences })
            });
            
            if (response.ok) {
                console.log('Preferences updated successfully');
            }
        } catch (error) {
            console.error('Error updating preferences:', error);
        }
    }

    async addToSearchHistory(query) {
        if (!this.user) return;

        try {
            await fetch('/api/user/search-history', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ query })
            });
        } catch (error) {
            console.error('Error updating search history:', error);
        }
    }

    async saveUserLocation(lat, lon) {
        if (!this.user) return;

        try {
            const response = await fetch(`/api/weather/current?lat=${lat}&lon=${lon}`);
            const weatherData = await response.json();
            
            const location = {
                city: weatherData.name,
                country: weatherData.sys.country,
                lat: lat,
                lon: lon
            };

            await fetch('/api/user/location', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ location })
            });
        } catch (error) {
            console.error('Error saving location:', error);
        }
    }

    async toggleFavoriteCity() {
        if (!this.currentWeather || !this.user) {
            this.showNotification('Please login to add favorites', 'warning');
            return;
        }

        const city = this.currentWeather.name;
        const country = this.currentWeather.sys?.country || '';
        
        try {
            const response = await fetch('/api/user/favorite-city', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ city, country })
            });
            
            const data = await response.json();
            
            if (data.success) {
                this.favoriteCities = data.favorites || [];
                this.updateFavoriteButton();
                this.updateFavoriteCitiesDisplay();
                this.showNotification(data.message, 'success');
            }
        } catch (error) {
            console.error('Error toggling favorite:', error);
            this.showNotification('Failed to update favorites', 'error');
        }
    }

    updateFavoriteButton() {
        const favoriteBtn = document.querySelector('.btn-favorite');
        if (!favoriteBtn || !this.currentWeather) return;
        
        const city = this.currentWeather.name;
        const isFavorite = this.favoriteCities.some(fav => fav.name === city);
        
        if (isFavorite) {
            favoriteBtn.innerHTML = '<i class="fas fa-heart"></i> Remove Favorite';
            favoriteBtn.classList.add('active');
        } else {
            favoriteBtn.innerHTML = '<i class="far fa-heart"></i> Add Favorite';
            favoriteBtn.classList.remove('active');
        }
    }

    updateFavoriteCitiesDisplay() {
        const container = document.getElementById('favoriteCities');
        if (!container) return;
        
        container.innerHTML = '';
        
        if (this.favoriteCities.length === 0) {
            container.innerHTML = '<div class="no-favorites">No favorite cities yet</div>';
            return;
        }
        
        this.favoriteCities.forEach(city => {
            const cityElement = document.createElement('div');
            cityElement.className = 'favorite-city';
            cityElement.innerHTML = `
                <span>${city.name}${city.country ? `, ${city.country}` : ''}</span>
                <button onclick="window.weatherApp.removeFavoriteCity('${city.name}')" 
                        title="Remove from favorites">
                    <i class="fas fa-times"></i>
                </button>
            `;
            container.appendChild(cityElement);
        });
    }

    async removeFavoriteCity(cityName) {
        if (!this.user) return;
        await this.toggleFavoriteCity();
    }

    async loadInitialWeather() {
        if (this.user?.location) {
            if (this.user.location.lat && this.user.location.lon) {
                await this.getWeatherByCoords(this.user.location.lat, this.user.location.lon);
            } else if (this.user.location.city) {
                await this.getWeatherByCity(this.user.location.city);
            }
        } else {
            await this.getWeatherByCity('New Delhi');
        }
    }

    async loadDashboardStats() {
        try {
            const response = await fetch('/api/dashboard/stats');
            if (response.ok) {
                const stats = await response.json();
                this.updateDashboardStats(stats);
            }
        } catch (error) {
            console.error('Error loading dashboard stats:', error);
        }
    }

    updateDashboardStats(stats) {
        const statsElements = {
            'searchCount': stats.totalSearches,
            'favoriteCount': stats.favoriteCities,
            'daysActive': stats.daysActive
        };
        
        Object.entries(statsElements).forEach(([id, value]) => {
            const element = document.getElementById(id);
            if (element) {
                element.textContent = value;
            }
        });
    }

    checkForAlerts() {
        if (!this.currentWeather) return;

        const alerts = [];
        
        if (this.currentWeather.wind.speed > 15) {
            alerts.push({
                type: 'warning',
                message: `High wind warning: ${Math.round(this.currentWeather.wind.speed * 3.6)} km/h winds`,
                icon: 'fa-wind'
            });
        }
        
        if (this.currentWeather.main.temp > 35) {
            alerts.push({
                type: 'danger',
                message: 'Heat wave warning: Extreme temperatures',
                icon: 'fa-temperature-high'
            });
        }
        
        if (this.currentWeather.main.temp < 0) {
            alerts.push({
                type: 'warning',
                message: 'Freezing temperature warning',
                icon: 'fa-temperature-low'
            });
        }
        
        if (this.currentWeather.weather[0].main === 'Thunderstorm') {
            alerts.push({
                type: 'danger',
                message: 'Thunderstorm warning: Seek shelter',
                icon: 'fa-bolt'
            });
        }
        
        if (this.airQualityData && this.airQualityData.aqi >= 4) {
            alerts.push({
                type: 'warning',
                message: `Poor air quality: ${this.airQualityData.level}`,
                icon: 'fa-industry'
            });
        }
        
        if (alerts.length > 0) {
            this.showAlertNotification(alerts);
        }
    }

    showAlertNotification(alerts) {
        const alertContainer = document.getElementById('weatherAlerts');
        if (!alertContainer) return;
        
        alertContainer.innerHTML = alerts.map(alert => `
            <div class="alert alert-${alert.type}">
                <i class="fas ${alert.icon}"></i>
                <span>${alert.message}</span>
            </div>
        `).join('');
        
        alertContainer.style.display = 'block';
        
        setTimeout(() => {
            alertContainer.style.display = 'none';
        }, 30000);
    }

    async handleLogin() {
        const email = document.getElementById('loginEmail')?.value;
        const password = document.getElementById('loginPassword')?.value;
        
        if (!email || !password) {
            this.showNotification('Please enter email and password', 'warning');
            return;
        }
        
        this.showLoading();
        
        try {
            const response = await fetch('/api/auth/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email, password })
            });
            
            const data = await response.json();
            
            if (data.success) {
                this.user = data.user;
                this.updateUserInterface();
                this.showNotification(data.message || 'Login successful!', 'success');
                
                const loginModal = document.getElementById('loginModal');
                if (loginModal) loginModal.style.display = 'none';
                
                document.getElementById('loginEmail').value = '';
                document.getElementById('loginPassword').value = '';
                
                await this.loadUserPreferences();
                await this.loadDashboardStats();
                
                if (this.user.location) {
                    if (this.user.location.lat && this.user.location.lon) {
                        await this.getWeatherByCoords(this.user.location.lat, this.user.location.lon);
                    } else if (this.user.location.city) {
                        await this.getWeatherByCity(this.user.location.city);
                    }
                }
            } else {
                this.showNotification(data.error || 'Login failed', 'error');
            }
        } catch (error) {
            console.error('Login error:', error);
            this.showNotification('Login failed. Please try again.', 'error');
        } finally {
            this.hideLoading();
        }
    }

    async handleRegister() {
        const username = document.getElementById('regUsername')?.value;
        const email = document.getElementById('regEmail')?.value;
        const password = document.getElementById('regPassword')?.value;
        const location = document.getElementById('regLocation')?.value;
        
        if (!username || !email || !password) {
            this.showNotification('Please fill all required fields', 'warning');
            return;
        }
        
        if (password.length < 6) {
            this.showNotification('Password must be at least 6 characters', 'warning');
            return;
        }
        
        this.showLoading();
        
        try {
            const response = await fetch('/api/auth/register', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username, email, password, location })
            });
            
            const data = await response.json();
            
            if (data.success) {
                this.user = data.user;
                this.updateUserInterface();
                this.showNotification(data.message || 'Registration successful!', 'success');
                
                const registerModal = document.getElementById('registerModal');
                if (registerModal) registerModal.style.display = 'none';
                
                document.getElementById('regUsername').value = '';
                document.getElementById('regEmail').value = '';
                document.getElementById('regPassword').value = '';
                document.getElementById('regLocation').value = '';
                
                await this.loadUserPreferences();
            } else {
                this.showNotification(data.error || 'Registration failed', 'error');
            }
        } catch (error) {
            console.error('Registration error:', error);
            this.showNotification('Registration failed. Please try again.', 'error');
        } finally {
            this.hideLoading();
        }
    }

    async logout() {
        try {
            const response = await fetch('/api/auth/logout');
            const data = await response.json();
            
            if (data.success) {
                this.user = null;
                this.favoriteCities = [];
                this.updateUserInterface();
                this.showNotification(data.message || 'Logged out successfully', 'info');
                
                setTimeout(() => {
                    window.location.reload();
                }, 1000);
            }
        } catch (error) {
            console.error('Logout error:', error);
            this.showNotification('Logout failed', 'error');
        }
    }

    showLoading() {
        const loading = document.getElementById('loading');
        if (loading) {
            loading.style.display = 'flex';
        }
    }

    hideLoading() {
        const loading = document.getElementById('loading');
        if (loading) {
            loading.style.display = 'none';
        }
    }

    showNotification(message, type = 'info') {
        const notification = document.getElementById('notification');
        if (!notification) return;
        
        notification.textContent = message;
        notification.className = `notification ${type}`;
        notification.classList.add('show');
        
        setTimeout(() => {
            notification.classList.remove('show');
        }, 3000);
    }

    shareWeather() {
        if (!this.currentWeather) {
            this.showNotification('No weather data to share', 'warning');
            return;
        }

        const shareText = `🌤️ Current weather in ${this.currentWeather.name}: ${this.currentWeather.main.temp}°C, ${this.currentWeather.weather[0].description}. Check out WeatherSphere for more details!`;
        
        if (navigator.share) {
            navigator.share({
                title: `Weather in ${this.currentWeather.name}`,
                text: shareText,
                url: window.location.href
            }).catch(error => {
                console.log('Sharing cancelled or failed:', error);
            });
        } else {
            navigator.clipboard.writeText(shareText).then(() => {
                this.showNotification('Weather information copied to clipboard!', 'success');
            }).catch(err => {
                console.error('Failed to copy:', err);
                this.showNotification('Failed to share weather', 'error');
            });
        }
    }

    exportWeatherData() {
        if (!this.currentWeather || !this.forecastData) {
            this.showNotification('No weather data to export', 'warning');
            return;
        }

        const data = {
            current: this.currentWeather,
            forecast: this.forecastData,
            airQuality: this.airQualityData,
            timestamp: new Date().toISOString(),
            exportedFrom: 'WeatherSphere Pro',
            developer: 'Vidyansh Yadav'
        };

        const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `weather-data-${this.currentWeather.name}-${new Date().toISOString().split('T')[0]}.json`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        
        this.showNotification('Weather data exported successfully!', 'success');
    }

    speakWeather() {
        if (!this.currentWeather || !('speechSynthesis' in window)) {
            this.showNotification('Voice report not available', 'warning');
            return;
        }

        const utterance = new SpeechSynthesisUtterance();
        utterance.text = `Current weather in ${this.currentWeather.name} is ${this.currentWeather.main.temp} degrees Celsius with ${this.currentWeather.weather[0].description}. Humidity is ${this.currentWeather.main.humidity} percent and wind speed is ${Math.round(this.currentWeather.wind.speed * 3.6)} kilometers per hour.`;
        utterance.rate = 1;
        utterance.pitch = 1;
        utterance.volume = 1;
        
        speechSynthesis.cancel();
        speechSynthesis.speak(utterance);
        
        this.showNotification('Speaking weather report...', 'info');
    }

    refreshWeather() {
        if (this.currentWeather) {
            this.getWeatherByCity(this.currentWeather.name);
        } else {
            this.getWeatherByCity('New Delhi');
        }
    }

    useMockData(city) {
        console.log('Using mock data for:', city);
        
        this.currentWeather = {
            name: city || 'Demo City',
            sys: { country: 'IN' },
            main: {
                temp: 25,
                feels_like: 26,
                humidity: 65,
                pressure: 1013,
                temp_min: 22,
                temp_max: 28
            },
            weather: [{
                main: 'Clear',
                description: 'clear sky',
                icon: '01d'
            }],
            wind: {
                speed: 3.6,
                deg: 180
            },
            clouds: { all: 20 },
            visibility: 10000,
            coord: { lat: 28.4, lon: 77.3 }
        };
        
        this.forecastData = {
            daily: [
                { day: 'Today', temp_min: 22, temp_max: 28, icon: '01d', description: 'clear sky', humidity: 65, wind_speed: 13 },
                { day: 'Tue', temp_min: 23, temp_max: 29, icon: '02d', description: 'few clouds', humidity: 60, wind_speed: 12 },
                { day: 'Wed', temp_min: 24, temp_max: 30, icon: '03d', description: 'scattered clouds', humidity: 58, wind_speed: 11 },
                { day: 'Thu', temp_min: 23, temp_max: 29, icon: '04d', description: 'broken clouds', humidity: 62, wind_speed: 10 },
                { day: 'Fri', temp_min: 22, temp_max: 28, icon: '09d', description: 'shower rain', humidity: 70, wind_speed: 14 }
            ]
        };
        
        this.airQualityData = {
            aqi: 2,
            level: 'Fair'
        };
        
        this.updateWeatherDisplay();
        this.updateForecastDisplay();
        this.updateAirQualityDisplay();
        this.updateCharts();
        
        this.showNotification('Using demo data for ' + city, 'info');
    }
}

// ==================== GLOBAL FUNCTIONS FOR HTML ====================

function toggleFavorite() {
    if (window.weatherApp) {
        window.weatherApp.toggleFavoriteCity();
    } else {
        console.error('WeatherApp not initialized');
    }
}

function shareWeather() {
    if (window.weatherApp) {
        window.weatherApp.shareWeather();
    }
}

function exportData() {
    if (window.weatherApp) {
        window.weatherApp.exportWeatherData();
    }
}

function speakWeather() {
    if (window.weatherApp) {
        window.weatherApp.speakWeather();
    }
}

function refreshWeather() {
    if (window.weatherApp) {
        window.weatherApp.refreshWeather();
    }
}

function toggleMenu() {
    const navLinks = document.querySelector('.nav-links');
    if (navLinks) {
        navLinks.classList.toggle('active');
    }
}

function scrollToSection(sectionId) {
    const section = document.getElementById(sectionId);
    if (section) {
        section.scrollIntoView({ behavior: 'smooth' });
    }
}

function showModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) {
        modal.style.display = 'block';
    }
}

function closeModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) {
        modal.style.display = 'none';
    }
}

async function handleLogin() {
    if (window.weatherApp) {
        await window.weatherApp.handleLogin();
    }
}

async function handleRegister() {
    if (window.weatherApp) {
        await window.weatherApp.handleRegister();
    }
}

async function logout() {
    if (window.weatherApp) {
        await window.weatherApp.logout();
    }
}

// ==================== INITIALIZE APP ====================
document.addEventListener('DOMContentLoaded', () => {
    window.weatherApp = new WeatherApp();
    
    // Add CSS for animations
    const style = document.createElement('style');
    style.textContent = `
        .animate-pop {
            animation: pop 0.3s ease;
        }
        
        @keyframes pop {
            0% { transform: scale(0.9); opacity: 0.7; }
            100% { transform: scale(1); opacity: 1; }
        }
        
        .weather-icon-img {
            animation: float 3s ease-in-out infinite;
        }
        
        @keyframes float {
            0%, 100% { transform: translateY(0); }
            50% { transform: translateY(-10px); }
        }
        
        .uv-low { color: #2ecc71; }
        .uv-moderate { color: #f39c12; }
        .uv-high { color: #e67e22; }
        .uv-very-high { color: #e74c3c; }
        .uv-extreme { color: #8e44ad; }
        
        .aqi-good { color: #2ecc71; }
        .aqi-fair { color: #f1c40f; }
        .aqi-moderate { color: #e67e22; }
        .aqi-poor { color: #e74c3c; }
        .aqi-very-poor { color: #8e44ad; }
        
        .alert {
            animation: slideIn 0.3s ease;
        }
        
        @keyframes slideIn {
            from { transform: translateY(-20px); opacity: 0; }
            to { transform: translateY(0); opacity: 1; }
        }
        
        .btn-favorite.active {
            background: rgba(231, 76, 60, 0.2);
            color: #e74c3c;
        }
        
        .btn-favorite.active:hover {
            background: rgba(231, 76, 60, 0.3);
        }
        
        .no-favorites {
            text-align: center;
            padding: 20px;
            opacity: 0.7;
            font-style: italic;
        }
        
        .map-attribution {
            text-align: center;
            padding: 5px;
            font-size: 0.8rem;
            opacity: 0.7;
        }
        
        .map-attribution a {
            color: #3498db;
            text-decoration: none;
        }
        
        .map-attribution a:hover {
            text-decoration: underline;
        }
        
        .nav-links.active {
            display: flex !important;
        }
        
        @media (max-width: 768px) {
            .nav-links {
                display: none;
                flex-direction: column;
                width: 100%;
                text-align: center;
                padding: 20px 0;
            }
            
            .menu-toggle {
                display: flex;
                flex-direction: column;
                cursor: pointer;
            }
            
            .menu-toggle span {
                width: 25px;
                height: 3px;
                background: white;
                margin: 3px 0;
                transition: 0.3s;
            }
        }
        
        @media (min-width: 769px) {
            .menu-toggle {
                display: none;
            }
            
            .nav-links {
                display: flex !important;
            }
        }
    `;
    document.head.appendChild(style);
    
    console.log('WeatherSphere initialized successfully!');
});

// Make functions globally available
window.toggleFavorite = toggleFavorite;
window.shareWeather = shareWeather;
window.exportData = exportData;
window.speakWeather = speakWeather;
window.refreshWeather = refreshWeather;
window.toggleMenu = toggleMenu;
window.scrollToSection = scrollToSection;
window.showModal = showModal;
window.closeModal = closeModal;
window.handleLogin = handleLogin;
window.handleRegister = handleRegister;
window.logout = logout;