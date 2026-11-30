// Sesuaikan dengan IP Public / Domain EC2 Back-End (atau Load Balancer)
const API_BASE_URL = "http://localhost:5000/api";

// State lokal untuk sesi aktif & cache tampilan
let currentUser = JSON.parse(localStorage.getItem("bookrent_user")) || null;
let booksCache = [];
let usersCache = [];
let rentalsCache = [];

// ==================== HELPER HTTP REQUEST ====================
async function apiRequest(endpoint, method = "GET", body = null) {
  const options = {
    method,
    headers: { "Content-Type": "application/json" },
  };
  if (body !== null) {
    options.body = JSON.stringify(body);
  }

  const response = await fetch(`${API_BASE_URL}${endpoint}`, options);
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.message || data.error || `HTTP Error ${response.status}`);
  }
  return data;
}

function showToast(message) {
  const toast = document.getElementById("toast");
  toast.textContent = message;
  toast.classList.remove("hidden");
  setTimeout(() => toast.classList.add("hidden"), 3500);
}

// ==================== NAVIGATION ====================
function navigateTo(page) {
  document.querySelectorAll(".view").forEach((el) => el.classList.add("hidden"));
  document.querySelectorAll(".nav-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.page === page);
  });

  const target = document.getElementById(`view-${page}`);
  if (target) target.classList.remove("hidden");

  if (page === "catalog") loadBooks();
  if (page === "rentals") loadRentals();
  if (page === "admin") loadAdminDashboard();
}

function updateAuthUI() {
  const badge = document.getElementById("currentUserBadge");
  const loginBtn = document.getElementById("loginNavBtn");
  const logoutBtn = document.getElementById("logoutNavBtn");

  if (currentUser) {
    badge.textContent = `${currentUser.full_name} (${currentUser.role})`;
    badge.classList.remove("hidden");
    loginBtn.classList.add("hidden");
    logoutBtn.classList.remove("hidden");
  } else {
    badge.classList.add("hidden");
    loginBtn.classList.remove("hidden");
    logoutBtn.classList.add("hidden");
  }
}

// ==================== AUTH: LOGIN & REGISTER ====================
async function handleRegister(event) {
  event.preventDefault();
  const payload = {
    full_name: document.getElementById("regFullName").value.trim(),
    email: document.getElementById("regEmail").value.trim(),
    phone_number: document.getElementById("regPhone").value.trim(),
    address: document.getElementById("regAddress").value.trim(),
    role: document.getElementById("regRole").value,
    account_status: "active",
  };

  try {
    const res = await apiRequest("/users", "POST", payload);
    currentUser = res.data || res;
    localStorage.setItem("bookrent_user", JSON.stringify(currentUser));
    updateAuthUI();
    showToast(res.message || "Registrasi berhasil!");
    navigateTo(currentUser.role === "admin" ? "admin" : "catalog");
  } catch (err) {
    showToast(`Register gagal: ${err.message}`);
  }
}

async function handleLogin(event) {
  event.preventDefault();
  const email = document.getElementById("loginEmail").value.trim().toLowerCase();

  try {
    const res = await apiRequest("/users", "GET");
    const users = Array.isArray(res) ? res : res.data || [];
    const found = users.find((u) => u.email.toLowerCase() === email);

    if (!found) {
      showToast("Email tidak ditemukan. Silakan register terlebih dahulu.");
      return;
    }
    if (found.account_status !== "active") {
      showToast("Akun berstatus inactive. Hubungi administrator.");
      return;
    }

    currentUser = found;
    localStorage.setItem("bookrent_user", JSON.stringify(currentUser));
    updateAuthUI();
    showToast(`Selamat datang kembali, ${currentUser.full_name}!`);
    navigateTo(currentUser.role === "admin" ? "admin" : "catalog");
  } catch (err) {
    showToast(`Login error: ${err.message}`);
  }
}

function logoutUser() {
  currentUser = null;
  localStorage.removeItem("bookrent_user");
  updateAuthUI();
  showToast("Berhasil logout.");
  navigateTo("login");
}

// ==================== CATALOG & BOOK DETAILS ====================
async function loadBooks() {
  try {
    const res = await apiRequest("/books?active_only=false", "GET");
    booksCache = Array.isArray(res) ? res : res.data || [];
    const activeBooks = booksCache.filter((b) => b.is_active !== false);
    renderBookGrid(activeBooks);
  } catch (err) {
    showToast(`Gagal memuat katalog: ${err.message}`);
  }
}

function filterBooks() {
  const keyword = document.getElementById("searchInput").value.toLowerCase();
  const category = document.getElementById("categoryFilter").value;

  const filtered = booksCache.filter((book) => {
    const matchKeyword =
      book.title.toLowerCase().includes(keyword) ||
      book.author.toLowerCase().includes(keyword) ||
      book.category.toLowerCase().includes(keyword);
    const matchCategory = !category || book.category.toLowerCase() === category.toLowerCase();
    return matchKeyword && matchCategory && book.is_active !== false;
  });

  renderBookGrid(filtered);
}

function renderBookGrid(books) {
  const grid = document.getElementById("bookGrid");
  if (!books.length) {
    grid.innerHTML = `<p class="subtitle">Tidak ada buku yang sesuai dengan pencarian.</p>`;
    return;
  }

  grid.innerHTML = books
    .map(
      (b) => `
      <article class="book-card">
        <div class="book-card-top">
          <div class="book-cover-box">BOOK<br/>COVER</div>
          <div class="book-info">
            <h4>${b.title}</h4>
            <p class="book-meta">${b.author}</p>
            <p class="book-meta">${b.category}</p>
          </div>
        </div>
        <div class="book-card-bottom">
          <span class="stock-text ${b.available_copies <= 0 ? "out" : ""}">
            ${b.available_copies} copies available
          </span>
          <button class="btn btn-primary btn-sm" onclick="viewBookDetails('${b.book_id}')">
            View details
          </button>
        </div>
      </article>
    `
    )
    .join("");
}

async function viewBookDetails(bookId) {
  try {
    const res = await apiRequest(`/books/${bookId}`, "GET");
    const b = res.data || res;

    document.getElementById("bookDetailContainer").innerHTML = `
      <div class="detail-cover">BOOK COVER</div>
      <div class="detail-info">
        <h2>${b.title}</h2>
        <p class="book-meta"><strong>Author:</strong> ${b.author}</p>
        <p class="book-meta"><strong>Category:</strong> ${b.category}</p>
        <p class="book-meta"><strong>ISBN:</strong> ${b.isbn || "-"}</p>
        <p class="book-meta"><strong>Publication Year:</strong> ${b.publication_year ?? "-"}</p>
        <div class="availability-banner">
          Availability: ${b.available_copies} of ${b.total_copies} copies available
        </div>
        <p class="book-meta">Rental period: 7 days (default)</p>
        <div class="detail-actions">
          <button class="btn btn-primary" ${b.available_copies <= 0 ? "disabled" : ""}
            onclick="rentBook('${b.book_id}')">
            Rent this book
          </button>
          <button class="btn btn-outline" onclick="navigateTo('catalog')">Back to catalog</button>
        </div>
      </div>
    `;
    navigateTo("details");
  } catch (err) {
    showToast(`Gagal memuat detail buku: ${err.message}`);
  }
}

async function rentBook(bookId) {
  if (!currentUser) {
    showToast("Silakan login atau register terlebih dahulu untuk menyewa buku.");
    navigateTo("login");
    return;
  }

  try {
    const res = await apiRequest("/rentals", "POST", {
      user_id: currentUser.user_id,
      book_id: bookId,
    });
    showToast(res.message || "Buku berhasil disewa!");
    navigateTo("rentals");
  } catch (err) {
    showToast(`Penyewaan gagal: ${err.message}`);
  }
}

// ==================== MY RENTALS & RETURN ====================
async function loadRentals() {
  try {
    const query =
      currentUser && currentUser.role === "member"
        ? `/rentals?user_id=${encodeURIComponent(currentUser.user_id)}`
        : "/rentals";

    const [rentalsRes, booksRes] = await Promise.all([
      apiRequest(query, "GET"),
      apiRequest("/books?active_only=false", "GET"),
    ]);

    rentalsCache = Array.isArray(rentalsRes) ? rentalsRes : rentalsRes.data || [];
    booksCache = Array.isArray(booksRes) ? booksRes : booksRes.data || [];

    const bookMap = Object.fromEntries(booksCache.map((b) => [b.book_id, b.title]));
    const tbody = document.getElementById("myRentalsBody");

    if (!rentalsCache.length) {
      tbody.innerHTML = `<tr><td colspan="7">Belum ada transaksi penyewaan.</td></tr>`;
      return;
    }

    tbody.innerHTML = rentalsCache
      .map(
        (r) => `
        <tr>
          <td><strong>${r.rental_id}</strong></td>
          <td>${bookMap[r.book_id] || r.book_title || r.book_id}</td>
          <td>${r.user_id}</td>
          <td>${r.rental_date}</td>
          <td>${r.due_date}</td>
          <td><span class="badge badge-${r.status}">${r.status}</span></td>
          <td>
            ${
              r.status !== "returned"
                ? `<button class="btn btn-primary btn-sm" onclick="returnBook('${r.rental_id}')">Return</button>`
                : `<span class="book-meta">Completed (${r.return_date || "-"})</span>`
            }
          </td>
        </tr>
      `
    )
    .join("");
  } catch (err) {
    showToast(`Gagal memuat riwayat sewa: ${err.message}`);
  }
}

async function returnBook(rentalId) {
  try {
    // Mengirim objek JSON {} sesuai validasi get_json_body(request) di rentals.py
    const res = await apiRequest(`/rentals/${rentalId}/return`, "PATCH", {});
    showToast(res.message || `Transaksi ${rentalId} berhasil dikembalikan!`);
    loadRentals();
    loadAdminDashboard();
  } catch (err) {
    showToast(`Pengembalian gagal: ${err.message}`);
  }
}

// ==================== ADMIN DASHBOARD CRUD ====================
function switchAdminTab(tabName, btnEl) {
  document.querySelectorAll(".admin-tab").forEach((t) => t.classList.add("hidden"));
  document.querySelectorAll(".sidebar-btn").forEach((b) => b.classList.remove("active"));
  document.getElementById(`admin-tab-${tabName}`).classList.remove("hidden");
  if (btnEl) btnEl.classList.add("active");
}

async function loadAdminDashboard() {
  try {
    const [booksRes, usersRes, rentalsRes] = await Promise.all([
      apiRequest("/books?active_only=false", "GET"),
      apiRequest("/users", "GET"),
      apiRequest("/rentals", "GET"),
    ]);

    booksCache = Array.isArray(booksRes) ? booksRes : booksRes.data || [];
    usersCache = Array.isArray(usersRes) ? usersRes : usersRes.data || [];
    rentalsCache = Array.isArray(rentalsRes) ? rentalsRes : rentalsRes.data || [];

    // Update KPI Cards
    document.getElementById("kpiTotalBooks").textContent = booksCache.length;
    document.getElementById("kpiAvailableCopies").textContent = booksCache.reduce(
      (sum, b) => sum + (b.available_copies || 0),
      0
    );
    document.getElementById("kpiActiveRentals").textContent = rentalsCache.filter(
      (r) => r.status !== "returned"
    ).length;
    document.getElementById("kpiTotalUsers").textContent = usersCache.length;

    // Render Admin Books Table
    document.getElementById("adminBooksBody").innerHTML = booksCache
      .map(
        (b) => `
        <tr>
          <td>${b.book_id}</td>
          <td>${b.title} ${b.is_active === false ? "(Inactive)" : ""}</td>
          <td>${b.author}</td>
          <td>${b.category}</td>
          <td>${b.available_copies} / ${b.total_copies}</td>
          <td>
            <button class="btn btn-outline btn-sm" onclick="openBookModal('${b.book_id}')">Edit</button>
            <button class="btn btn-danger" onclick="deleteBook('${b.book_id}')">Delete</button>
          </td>
        </tr>
      `
      )
      .join("");

    // Render Admin Users Table
    document.getElementById("adminUsersBody").innerHTML = usersCache
      .map(
        (u) => `
        <tr>
          <td>${u.user_id}</td>
          <td>${u.full_name}</td>
          <td>${u.email}</td>
          <td>${u.role}</td>
          <td>${u.account_status}</td>
          <td>
            <button class="btn btn-danger" onclick="deleteUser('${u.user_id}')">Deactivate / Delete</button>
          </td>
        </tr>
      `
      )
      .join("");

    // Render Admin Rentals Table
    document.getElementById("adminRentalsBody").innerHTML = rentalsCache
      .map(
        (r) => `
        <tr>
          <td>${r.rental_id}</td>
          <td>${r.user_id}</td>
          <td>${r.book_id}</td>
          <td>${r.rental_date}</td>
          <td>${r.due_date}</td>
          <td><span class="badge badge-${r.status}">${r.status}</span></td>
          <td>
            ${
              r.status !== "returned"
                ? `<button class="btn btn-primary btn-sm" onclick="returnBook('${r.rental_id}')">Mark Returned</button>`
                : "-"
            }
          </td>
        </tr>
      `
      )
      .join("");
  } catch (err) {
    showToast(`Gagal memuat data admin: ${err.message}`);
  }
}

function openBookModal(bookId = "") {
  const modal = document.getElementById("bookModal");
  document.getElementById("editBookId").value = bookId;

  if (bookId) {
    const b = booksCache.find((item) => item.book_id === bookId);
    document.getElementById("bookModalTitle").textContent = `Edit Book (${bookId})`;
    document.getElementById("bookTitle").value = b.title;
    document.getElementById("bookAuthor").value = b.author;
    document.getElementById("bookCategory").value = b.category;
    document.getElementById("bookIsbn").value = b.isbn || "";
    document.getElementById("bookYear").value = b.publication_year || 2024;
    document.getElementById("bookCopies").value = b.total_copies;
  } else {
    document.getElementById("bookModalTitle").textContent = "Add New Book";
    document.getElementById("bookForm").reset();
  }
  modal.classList.remove("hidden");
}

function closeBookModal() {
  document.getElementById("bookModal").classList.add("hidden");
}

async function handleSaveBook(event) {
  event.preventDefault();
  const editId = document.getElementById("editBookId").value;
  const totalCopies = parseInt(document.getElementById("bookCopies").value, 10);

  // Sesuai books.py: PUT tidak boleh mengirim available_copies karena dihitung otomatis oleh backend
  const payload = {
    title: document.getElementById("bookTitle").value.trim(),
    author: document.getElementById("bookAuthor").value.trim(),
    category: document.getElementById("bookCategory").value.trim(),
    isbn: document.getElementById("bookIsbn").value.trim(),
    publication_year: parseInt(document.getElementById("bookYear").value, 10),
    total_copies: totalCopies,
    is_active: true,
  };

  try {
    if (editId) {
      const res = await apiRequest(`/books/${editId}`, "PUT", payload);
      showToast(res.message || `Buku ${editId} berhasil diperbarui.`);
    } else {
      const res = await apiRequest("/books", "POST", payload);
      showToast(res.message || "Buku baru berhasil ditambahkan.");
    }
    closeBookModal();
    loadAdminDashboard();
  } catch (err) {
    showToast(`Gagal menyimpan buku: ${err.message}`);
  }
}

async function deleteBook(bookId) {
  try {
    const res = await apiRequest(`/books/${bookId}`, "DELETE");
    showToast(res.message || `Buku ${bookId} dihapus/dinonaktifkan.`);
    loadAdminDashboard();
  } catch (err) {
    showToast(`Gagal menghapus buku: ${err.message}`);
  }
}

async function deleteUser(userId) {
  try {
    const res = await apiRequest(`/users/${userId}`, "DELETE");
    showToast(res.message || `User ${userId} dihapus/dinonaktifkan.`);
    loadAdminDashboard();
  } catch (err) {
    showToast(`Gagal menghapus user: ${err.message}`);
  }
}

// INITIALIZE APP
updateAuthUI();
loadBooks();