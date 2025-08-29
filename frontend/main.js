document.addEventListener('DOMContentLoaded', () => {
    console.log('DOM fully loaded and parsed');

    const loginView = document.getElementById('login-view');
    const mainAppContainer = document.getElementById('main-app-container');
    const loginForm = document.getElementById('login-form');
    const loginErrorMessage = document.getElementById('login-error-message');
    const usernameInput = document.getElementById('username');
    const passwordInput = document.getElementById('password');

    let socket; // Declare socket globally or in a scope accessible after login

    // --- View Switching Logic ---
    const menuItems = document.querySelectorAll('.menu-item');
    const views = document.querySelectorAll('.view');

    function showView(viewId) {
        views.forEach(view => {
            view.style.display = 'none';
        });

        const targetView = document.getElementById(viewId);
        if (targetView) {
            targetView.style.display = 'block';
        } else {
            console.error('View not found:', viewId);
        }
    }

    // --- Login Functionality ---
    loginForm.addEventListener('submit', async (event) => {
        event.preventDefault(); // Prevent default form submission

        const username = usernameInput.value;
        const password = passwordInput.value;

        try {
            const response = await fetch('/api/login', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ username, password }),
            });

            const data = await response.json();

            if (response.ok) {
                localStorage.setItem('token', data.token); // Store JWT token
                localStorage.setItem('userId', data.user.id); // Store userId
                localStorage.setItem('username', data.user.username); // Store username

                loginView.style.display = 'none'; // Hide login form
                mainAppContainer.style.display = 'flex'; // Show main app content

                initializeSocket(data.token); // Initialize Socket.IO with token
                fetchDevices(); // Fetch initial list of devices
                showView('dashboard-view'); // Show dashboard
            } else {
                loginErrorMessage.style.display = 'block'; // Show error message
                loginErrorMessage.textContent = data.error || 'اسم المستخدم أو كلمة المرور غير صحيحة.';
            }
        } catch (error) {
            console.error('Login error:', error);
            loginErrorMessage.style.display = 'block';
            loginErrorMessage.textContent = 'حدث خطأ أثناء تسجيل الدخول. يرجى المحاولة مرة أخرى.';
        }
    });

    // --- Socket.IO Initialization ---
    function initializeSocket(token) {
        socket = io({
            auth: {
                token: token
            }
        });

        socket.on('connect', () => {
            console.log('Successfully connected to the server via Socket.IO!');
        });

        socket.on('disconnect', () => {
            console.log('Disconnected from the server.');
        });

        socket.on('deviceUpdate', (devices) => {
            console.log('Device update received:', devices);
            updateDevicesList(devices);
        });

        socket.on('newData', (data) => {
            console.log('New data received:', data);
            displayNewData(data);
        });
    }

    // --- Fetch Devices ---
    async function fetchDevices() {
        const token = localStorage.getItem('token');
        if (!token) {
            console.error('No token found. Please log in.');
            return;
        }

        try {
            const response = await fetch('/api/devices', {
                method: 'GET',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json',
                },
            });

            const devices = await response.json();

            if (response.ok) {
                updateDevicesList(devices);
            } else {
                console.error('Failed to fetch devices:', devices.error);
                // Handle token expiration or other errors
                if (response.status === 401 || response.status === 403) {
                    logout();
                }
            }
        } catch (error) {
            console.error('Error fetching devices:', error);
        }
    }

    // --- Update Devices List in UI ---
    function updateDevicesList(devices) {
        const devicesListDiv = document.getElementById('devices-list');
        devicesListDiv.innerHTML = ''; // Clear previous list

        if (devices.length === 0) {
            devicesListDiv.innerHTML = '<p>لا توجد أجهزة متصلة حاليًا.</p>';
            return;
        }

        const ul = document.createElement('ul');
        devices.forEach(device => {
            const li = document.createElement('li');
            li.innerHTML = `<i class="fas fa-mobile-alt"></i> ${device.device_name} (${device.device_model}) - ID: ${device.device_id}`;
            ul.appendChild(li);
        });
        devicesListDiv.appendChild(ul);
    }

    // --- Display New Data in UI ---
    function displayNewData(data) {
        const dataContainer = document.getElementById('data-container');
        const p = document.createElement('p');
        p.textContent = `Received ${data.dataType} from ${data.deviceId}: ${JSON.stringify(data.data)}`;
        dataContainer.prepend(p); // Add new data at the top
    }

    // --- Command Sending Functionality ---
    // Example: Add a button for "Get Messages" in dashboard-view
    // You would add similar buttons for other commands (getCalls, getLocation, startRecording, stopRecording)
    const getMessagesBtn = document.getElementById('get-messages-btn'); // Assuming you add this button in index.html
    if (getMessagesBtn) {
        getMessagesBtn.addEventListener('click', () => {
            const targetDeviceId = 'some_device_id'; // Replace with actual selected device ID
            sendCommand(targetDeviceId, 'getMessages');
        });
    }

    function sendCommand(targetDeviceId, command) {
        if (socket && socket.connected) {
            socket.emit('command', { targetDeviceId, command: { command: command } });
            console.log(`Command '${command}' sent to ${targetDeviceId}`);
        } else {
            console.error('Socket not connected. Cannot send command.');
        }
    }

    // --- Logout Functionality ---
    const logoutBtn = document.querySelector('[data-view="logout"]'); // Assuming you add data-view="logout" to the logout menu item
    if (logoutBtn) {
        logoutBtn.addEventListener('click', logout);
    }

    function logout() {
        localStorage.removeItem('token');
        localStorage.removeItem('userId');
        localStorage.removeItem('username');
        if (socket) {
            socket.disconnect();
        }
        mainAppContainer.style.display = 'none';
        loginView.style.display = 'flex'; // Show login form
        loginErrorMessage.style.display = 'none'; // Hide any previous error
        usernameInput.value = '';
        passwordInput.value = '';
    }

    // --- Button Functionality (existing) ---
    const downloadBtn = document.getElementById('download-apk-btn');
    if (downloadBtn) {
        downloadBtn.addEventListener('click', () => {
            window.location.href = '/download/android-app';
        });
    }

    const installGuideBtn = document.getElementById('install-guide-btn');
    if (installGuideBtn) {
        installGuideBtn.addEventListener('click', () => {
            alert('سيتم عرض دليل التثبيت هنا.');
        });
    }

    // Check for existing token on page load
    const existingToken = localStorage.getItem('token');
    if (existingToken) {
        // Attempt to re-initialize if token exists
        loginView.style.display = 'none';
        mainAppContainer.style.display = 'flex';
        initializeSocket(existingToken);
        fetchDevices();
        showView('dashboard-view');
    } else {
        // Show login form if no token
        loginView.style.display = 'flex';
        mainAppContainer.style.display = 'none';
    }

    // --- Menu Item Click Handlers (existing) ---
    menuItems.forEach(item => {
        item.addEventListener('click', function() {
            // Handle active class
            menuItems.forEach(i => i.classList.remove('active'));
            this.classList.add('active');

            // Show the corresponding view
            const viewId = this.dataset.view;
            if (viewId && viewId !== 'logout') { // Exclude logout from view switching
                showView(viewId);
            }
        });
    });
});