// KONFIGURASI SUPABASE
const SUPABASE_URL = "https://plwwshkxerjplbqymfpw.supabase.co";
const SUPABASE_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InBsd3dzaGt4ZXJqcGxicXltZnB3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjE3MTQ4MDUsImV4cCI6MjA3NzI5MDgwNX0.z8AZpyVZ8HhlP3PDohgAWuw78ePuOchRqhQffRNBWhU";

const supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

let currentUser = null;
let activeContactId = null;
let contacts = new Set();
let messageSubscription = null;
let userCache = {}; // Cache untuk menyimpan user data

// Elements
const userName = document.getElementById("userName");
const userEmail = document.getElementById("userEmail");
const userAvatarLarge = document.getElementById("userAvatarLarge");
const currentUserIdSpan = document.getElementById("currentUserId");
const copyBtn = document.getElementById("copyBtn");
const targetUserIdInput = document.getElementById("targetUserId");
const startChatBtn = document.getElementById("startChatBtn");
const contactsList = document.getElementById("contactsList");
const logoutBtn = document.getElementById("logoutBtn");
const emptyChatState = document.getElementById("emptyChatState");
const activeChatArea = document.getElementById("activeChatArea");
const chatHeaderAvatar = document.getElementById("chatHeaderAvatar");
const chatHeaderName = document.getElementById("chatHeaderName");
const chatHeaderId = document.getElementById("chatHeaderId");
const chatMessages = document.getElementById("chatMessages");
const messageInput = document.getElementById("messageInput");
const sendBtn = document.getElementById("sendBtn");

// Check Authentication
async function checkAuth() {
  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (!session) {
    window.location.href = "index.html";
    return;
  }

  currentUser = session.user;
  initializeApp();
}

// Get User Data from Profiles Table
async function getUserData(userId) {
  // Check cache first
  if (userCache[userId]) {
    return userCache[userId];
  }

  try {
    const { data, error } = await supabase
      .from("profiles")
      .select("username")
      .eq("id", userId)
      .single();

    if (error) throw error;

    userCache[userId] = data;
    return data;
  } catch (error) {
    // Fallback if profile not found
    if (userId === currentUser.id) {
      return { username: currentUser.user_metadata?.username || "You" };
    }
    return { username: "User" };
  }
}

// Initialize App
function initializeApp() {
  const username = currentUser.user_metadata?.username || "User";
  const email = currentUser.email;

  userName.textContent = username;
  userEmail.textContent = email;
  userAvatarLarge.textContent = username.charAt(0).toUpperCase();
  currentUserIdSpan.textContent = currentUser.id;

  loadContacts();
  subscribeToMessages();
}

// Copy User ID
copyBtn.addEventListener("click", () => {
  navigator.clipboard.writeText(currentUser.id);
  copyBtn.textContent = "✓ Copied";
  setTimeout(() => {
    copyBtn.textContent = "Copy";
  }, 2000);
});

// Start New Chat
startChatBtn.addEventListener("click", async () => {
  const targetId = targetUserIdInput.value.trim();

  if (!targetId) {
    alert("Masukkan User ID!");
    return;
  }

  if (targetId === currentUser.id) {
    alert("Tidak bisa chat dengan diri sendiri!");
    return;
  }

  contacts.add(targetId);
  updateContactsList();
  selectContact(targetId);
  targetUserIdInput.value = "";
});

// Load Contacts
async function loadContacts() {
  try {
    const { data, error } = await supabase
      .from("messages")
      .select("sender_id, receiver_id")
      .or(`sender_id.eq.${currentUser.id},receiver_id.eq.${currentUser.id}`);

    if (error) throw error;

    data.forEach((msg) => {
      const contactId =
        msg.sender_id === currentUser.id ? msg.receiver_id : msg.sender_id;
      contacts.add(contactId);
    });

    updateContactsList();
  } catch (error) {
    console.error("Error loading contacts:", error);
    contactsList.innerHTML = '<div class="loading">Error memuat kontak</div>';
  }
}

// Update Contacts List
async function updateContactsList() {
  if (contacts.size === 0) {
    contactsList.innerHTML = '<div class="loading">Belum ada kontak</div>';
    return;
  }

  contactsList.innerHTML = "";

  for (const contactId of contacts) {
    const contactDiv = document.createElement("div");
    contactDiv.className = "contact-item";
    if (contactId === activeContactId) {
      contactDiv.classList.add("active");
    }

    // Get user metadata
    const userData = await getUserData(contactId);
    const username = userData?.username || "User";
    const initial = username.charAt(0).toUpperCase();

    contactDiv.innerHTML = `
                    <div class="contact-avatar">${initial}</div>
                    <div class="contact-info">
                        <div class="contact-name">${username}</div>
                        <div class="contact-id">${contactId}</div>
                    </div>
                `;

    contactDiv.addEventListener("click", () =>
      selectContact(contactId, username)
    );
    contactsList.appendChild(contactDiv);
  }
}

// Select Contact
async function selectContact(contactId, username = null) {
  activeContactId = contactId;

  emptyChatState.style.display = "none";
  activeChatArea.style.display = "flex";

  // Get username if not provided
  if (!username) {
    const userData = await getUserData(contactId);
    username = userData?.username || "User";
  }

  const initial = username.charAt(0).toUpperCase();
  chatHeaderAvatar.textContent = initial;
  chatHeaderName.textContent = username;
  chatHeaderId.textContent = contactId.substring(0, 30) + "...";

  updateContactsList();
  loadMessages();
}

// Load Messages
async function loadMessages() {
  if (!activeContactId) return;

  try {
    const { data, error } = await supabase
      .from("messages")
      .select("*")
      .or(
        `and(sender_id.eq.${currentUser.id},receiver_id.eq.${activeContactId}),and(sender_id.eq.${activeContactId},receiver_id.eq.${currentUser.id})`
      )
      .order("created_at", { ascending: true });

    if (error) throw error;

    displayMessages(data);
  } catch (error) {
    console.error("Error loading messages:", error);
  }
}

// Display Messages
async function displayMessages(messages) {
  chatMessages.innerHTML = "";

  if (messages.length === 0) {
    chatMessages.innerHTML =
      '<div class="empty-chat"><p>Belum ada pesan. Mulai percakapan!</p></div>';
    return;
  }

  let lastDate = "";

  // Get usernames for sender and receiver
  const senderData = await getUserData(currentUser.id);
  const receiverData = await getUserData(activeContactId);
  const senderUsername =
    senderData?.username || currentUser.user_metadata?.username || "You";
  const receiverUsername = receiverData?.username || "User";

  messages.forEach((msg) => {
    const msgDate = new Date(msg.created_at).toLocaleDateString("id-ID", {
      day: "numeric",
      month: "long",
      year: "numeric",
    });

    if (msgDate !== lastDate) {
      const dateDiv = document.createElement("div");
      dateDiv.className = "message-date-divider";
      dateDiv.innerHTML = `<span>${msgDate}</span>`;
      chatMessages.appendChild(dateDiv);
      lastDate = msgDate;
    }

    const isSent = msg.sender_id === currentUser.id;
    const messageDiv = document.createElement("div");
    messageDiv.className = `message-wrapper ${isSent ? "sent" : "received"}`;

    const time = new Date(msg.created_at).toLocaleTimeString("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
    });

    const username = isSent ? senderUsername : receiverUsername;
    const avatar = username.charAt(0).toUpperCase();

    messageDiv.innerHTML = `
                    <div class="message-avatar-small">${avatar}</div>
                    <div class="message-content">
                        <div class="message-bubble">${escapeHtml(
                          msg.message
                        )}</div>
                        <div class="message-time">${time}</div>
                    </div>
                `;

    chatMessages.appendChild(messageDiv);
  });

  chatMessages.scrollTop = chatMessages.scrollHeight;
}

// Escape HTML
function escapeHtml(text) {
  const div = document.createElement("div");
  div.textContent = text;
  return div.innerHTML;
}

// Send Message
async function sendMessage() {
  const message = messageInput.value.trim();
  if (!message || !activeContactId) return;

  sendBtn.disabled = true;

  try {
    const { error } = await supabase.from("messages").insert({
      sender_id: currentUser.id,
      receiver_id: activeContactId,
      message: message,
    });

    if (error) throw error;

    messageInput.value = "";
    messageInput.style.height = "auto";
  } catch (error) {
    console.error("Error sending message:", error);
    alert("Gagal mengirim pesan!");
  } finally {
    sendBtn.disabled = false;
  }
}

// Auto-resize textarea
messageInput.addEventListener("input", function () {
  this.style.height = "auto";
  this.style.height = Math.min(this.scrollHeight, 120) + "px";
});

sendBtn.addEventListener("click", sendMessage);
messageInput.addEventListener("keypress", (e) => {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    sendMessage();
  }
});

// Subscribe to Messages
function subscribeToMessages() {
  messageSubscription = supabase
    .channel("messages")
    .on(
      "postgres_changes",
      {
        event: "INSERT",
        schema: "public",
        table: "messages",
      },
      (payload) => {
        const newMessage = payload.new;

        if (newMessage.sender_id === currentUser.id) {
          contacts.add(newMessage.receiver_id);
        } else if (newMessage.receiver_id === currentUser.id) {
          contacts.add(newMessage.sender_id);
        }

        updateContactsList();

        if (
          activeContactId &&
          (newMessage.sender_id === activeContactId ||
            newMessage.receiver_id === activeContactId)
        ) {
          loadMessages();
        }
      }
    )
    .subscribe();
}

// Logout
logoutBtn.addEventListener("click", async () => {
  if (confirm("Yakin ingin keluar?")) {
    await supabase.auth.signOut();
    if (messageSubscription) {
      messageSubscription.unsubscribe();
    }
    window.location.href = "index.html";
  }
});

// Initialize
checkAuth();
