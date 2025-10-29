// KONFIGURASI SUPABASE
const SUPABASE_URL = "https://plwwshkxerjplbqymfpw.supabase.co";
const SUPABASE_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InBsd3dzaGt4ZXJqcGxicXltZnB3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjE3MTQ4MDUsImV4cCI6MjA3NzI5MDgwNX0.z8AZpyVZ8HhlP3PDohgAWuw78ePuOchRqhQffRNBWhU";

const supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

// Elements
const authTabs = document.querySelectorAll(".auth-tab");
const authForm = document.getElementById("authForm");
const usernameGroup = document.getElementById("usernameGroup");
const authSubmitBtn = document.getElementById("authSubmitBtn");
const alertContainer = document.getElementById("alertContainer");

let isLoginMode = true;

// Auth Tabs
authTabs.forEach((tab) => {
  tab.addEventListener("click", () => {
    authTabs.forEach((t) => t.classList.remove("active"));
    tab.classList.add("active");

    isLoginMode = tab.dataset.tab === "login";

    if (isLoginMode) {
      usernameGroup.style.display = "none";
      authSubmitBtn.textContent = "Masuk ke ChatApp";
    } else {
      usernameGroup.style.display = "block";
      authSubmitBtn.textContent = "Daftar Sekarang";
    }

    alertContainer.innerHTML = "";
  });
});

// Show Alert
function showAlert(message, type = "error") {
  const icon = type === "error" ? "❌" : "✅";
  alertContainer.innerHTML = `<div class="alert alert-${type}"><span>${icon}</span>${message}</div>`;
  setTimeout(() => {
    alertContainer.innerHTML = "";
  }, 5000);
}

// Auth Form Submit
authForm.addEventListener("submit", async (e) => {
  e.preventDefault();

  const email = document.getElementById("email").value.trim();
  const password = document.getElementById("password").value.trim();
  const username = document.getElementById("username").value.trim();

  if (!email || !password) {
    showAlert("Email dan kata sandi harus diisi!");
    return;
  }

  if (!isLoginMode && !username) {
    showAlert("Nama pengguna harus diisi!");
    return;
  }

  if (password.length < 6) {
    showAlert("Kata sandi minimal 6 karakter!");
    return;
  }

  authSubmitBtn.disabled = true;
  authSubmitBtn.textContent = "⏳ Memproses...";

  try {
    if (isLoginMode) {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) throw error;

      showAlert("Login berhasil! Mengalihkan...", "success");

      // Redirect ke halaman chat
      setTimeout(() => {
        window.location.href = "chat.html";
      }, 1000);
    } else {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: { username },
        },
      });

      if (error) throw error;

      // Create profile in profiles table
      if (data.user) {
        const { error: profileError } = await supabase.from("profiles").insert({
          id: data.user.id,
          username: username,
          email: email,
        });

        if (profileError) {
          console.error("Error creating profile:", profileError);
        }
      }

      showAlert(
        "Registrasi berhasil! Silakan cek email untuk verifikasi kemudian login.",
        "success"
      );

      setTimeout(() => {
        authTabs[0].click();
        authForm.reset();
      }, 3000);
    }
  } catch (error) {
    showAlert(error.message);
  } finally {
    authSubmitBtn.disabled = false;
    authSubmitBtn.textContent = isLoginMode
      ? "Masuk ke ChatApp"
      : "Daftar Sekarang";
  }
});

// Check if already logged in
supabase.auth.getSession().then(({ data: { session } }) => {
  if (session) {
    window.location.href = "chat.html";
  }
});
