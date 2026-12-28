(function () {
  "use strict";

  const SETUP_KEY = "PASTE_YOUR_PUBLISHABLE_KEY_HERE";
  const WEEKLY_FOOD_LIMIT = 1000;
  const state = {
    client: null,
    user: null,
    expenses: [],
    stock: [],
    shopping: [],
    recipes: [],
    loading: false
  };

  const byId = (id) => document.getElementById(id);
  const escapeHtml = (value) => String(value == null ? "" : value)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  const money = (amount) => new Intl.NumberFormat("en-IN", {
    style: "currency", currency: "INR", maximumFractionDigits: 2
  }).format(Number(amount) || 0);
  const shortDate = (value) => {
    if (!value) return "";
    const date = new Date(value + (String(value).length === 10 ? "T00:00:00" : ""));
    return Number.isNaN(date.getTime()) ? "" : new Intl.DateTimeFormat("en-IN", {
      day: "numeric", month: "short", year: "numeric"
    }).format(date);
  };
  const localDateValue = (date) => {
    const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
    return local.toISOString().slice(0, 10);
  };

  function showMessage(message, type) {
    const element = byId("global-message");
    element.textContent = message;
    element.className = "notice" + (type === "info" ? " notice-info" : "");
    element.hidden = !message;
  }

  function showAuthMessage(message, isError) {
    const element = byId("auth-message");
    element.textContent = message || "";
    element.classList.toggle("error", Boolean(isError));
  }

  function setAuthBusy(isBusy) {
    byId("login-button").disabled = isBusy;
    byId("signup-button").disabled = isBusy;
    byId("login-button").textContent = isBusy ? "Please wait…" : "Log in";
    byId("signup-button").textContent = isBusy ? "Please wait…" : "Create account";
  }

  function setAuthenticated(user) {
    state.user = user || null;
    byId("auth-view").hidden = Boolean(user);
    byId("app-view").hidden = !user;
    byId("user-bar").hidden = !user;
    byId("user-email").textContent = user ? user.email || "" : "";
    byId("global-message").hidden = true;
    if (user) {
      byId("today-label").textContent = new Intl.DateTimeFormat("en-IN", {
        weekday: "short", day: "numeric", month: "short"
      }).format(new Date());
      loadData();
    } else {
      state.expenses = [];
      state.stock = [];
      state.shopping = [];
      state.recipes = [];
    }
  }

  async function loadData() {
    if (!state.client || !state.user) return;
    state.loading = true;
    byId("loading-indicator").hidden = false;
    showMessage("", "");
    const results = await Promise.all([
      state.client.from("expenses").select("*").order("expense_date", { ascending: false }),
      state.client.from("food_stock").select("*").order("created_at", { ascending: false }),
      state.client.from("shopping_items").select("*").order("created_at", { ascending: false }),
      state.client.from("recipes").select("*").order("created_at", { ascending: false })
    ]);
    state.loading = false;
    byId("loading-indicator").hidden = true;
    const names = ["expenses", "food stock", "shopping list", "recipes"];
    const failed = results.findIndex((result) => result.error);
    if (failed !== -1) {
      showMessage("Couldn't load " + names[failed] + ": " + results[failed].error.message, "error");
      return;
    }
    state.expenses = results[0].data || [];
    state.stock = results[1].data || [];
    state.shopping = results[2].data || [];
    state.recipes = results[3].data || [];
    renderAll();
  }

  function renderDashboard() {
    const expensesTotal = state.expenses.reduce((total, item) => total + (Number(item.amount) || 0), 0);
    const now = new Date();
    const weekStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const dayOfWeek = (weekStart.getDay() + 6) % 7;
    weekStart.setDate(weekStart.getDate() - dayOfWeek);
    const monday = localDateValue(weekStart);
    const today = localDateValue(now);
    const foodThisWeek = state.expenses.reduce((total, item) => {
      const isFood = String(item.category || "").toLowerCase() === "food";
      return isFood && item.expense_date >= monday && item.expense_date <= today
        ? total + (Number(item.amount) || 0) : total;
    }, 0);
    const pending = state.shopping.filter((item) => !item.is_done).length;
    byId("total-expenses").textContent = money(expensesTotal);
    byId("weekly-food").textContent = money(foodThisWeek);
    byId("stock-count").textContent = String(state.stock.length);
    byId("shopping-count").textContent = String(pending);
    byId("budget-amount").innerHTML = escapeHtml(money(foodThisWeek)) + " <span>/ " + escapeHtml(money(WEEKLY_FOOD_LIMIT)) + "</span>";
    const percent = Math.min(foodThisWeek / WEEKLY_FOOD_LIMIT * 100, 100);
    const progress = byId("budget-progress");
    progress.style.width = percent + "%";
    progress.classList.toggle("over-budget", foodThisWeek > WEEKLY_FOOD_LIMIT);
    const remaining = WEEKLY_FOOD_LIMIT - foodThisWeek;
    byId("budget-note").textContent = remaining >= 0
      ? money(remaining) + " left for food this week."
      : money(Math.abs(remaining)) + " over your food limit this week.";
    const progressBar = progress.parentElement;
    progressBar.setAttribute("aria-valuenow", String(Math.min(Math.round(foodThisWeek), WEEKLY_FOOD_LIMIT)));
    progressBar.setAttribute("aria-valuetext", money(foodThisWeek) + " of " + money(WEEKLY_FOOD_LIMIT));

    const recent = state.expenses.slice().sort((a, b) => String(b.expense_date).localeCompare(String(a.expense_date))).slice(0, 4);
    byId("recent-expenses").innerHTML = recent.length ? recent.map((item) =>
      '<div class="compact-item"><div class="item-main"><span class="item-title">' + escapeHtml(item.name) +
      '</span><span class="item-subtitle">' + escapeHtml(item.category) + " · " + escapeHtml(shortDate(item.expense_date)) +
      '</span></div><span class="item-amount">' + escapeHtml(money(item.amount)) + "</span></div>"
    ).join("") : '<div class="empty-state">No expenses yet. Add your first one in Expenses.</div>';
    const nextShopping = state.shopping.filter((item) => !item.is_done).slice(0, 4);
    byId("dashboard-shopping").innerHTML = nextShopping.length ? nextShopping.map((item) =>
      '<div class="compact-item"><div class="item-main"><span class="item-title">' + escapeHtml(item.item_name) +
      '</span><span class="item-subtitle">' + escapeHtml(item.quantity || "Quantity not set") +
      '</span></div><span class="count-badge">TO DO</span></div>'
    ).join("") : '<div class="empty-state">Nothing pending. Your shopping list is clear.</div>';
  }

  function renderExpenses() {
    const query = byId("expense-search").value.trim().toLowerCase();
    const visible = state.expenses.filter((item) =>
      [item.name, item.category, item.expense_date].some((value) => String(value || "").toLowerCase().includes(query))
    );
    byId("expense-total-badge").textContent = String(state.expenses.length);
    byId("expense-list").innerHTML = visible.length ? visible.map((item) =>
      '<div class="data-row"><div class="item-main"><span class="item-title">' + escapeHtml(item.name) +
      '</span><span class="item-subtitle">' + escapeHtml(item.category) + " · " + escapeHtml(shortDate(item.expense_date)) +
      '</span></div><div class="row-trailing"><span class="item-amount">' + escapeHtml(money(item.amount)) +
      '</span><button class="delete-button" type="button" data-delete="expenses" data-id="' + escapeHtml(item.id) +
      '" aria-label="Delete ' + escapeHtml(item.name) + '" title="Delete">×</button></div></div>'
    ).join("") : '<div class="empty-state">' + (query ? "No expenses match that search." : "No expenses added yet.") + "</div>";
  }

  function expiryMarkup(expiryDate) {
    if (!expiryDate) return "";
    const today = localDateValue(new Date());
    const remaining = Math.ceil((new Date(expiryDate + "T00:00:00").getTime() - new Date(today + "T00:00:00").getTime()) / 86400000);
    if (remaining < 0) return '<span class="expiry-badge expired">Expired · ' + escapeHtml(shortDate(expiryDate)) + "</span>";
    if (remaining <= 7) return '<span class="expiry-badge warning">' + (remaining === 0 ? "Expires today" : "Expires in " + remaining + "d") + " · " + escapeHtml(shortDate(expiryDate)) + "</span>";
    return '<span class="expiry-badge">Best before · ' + escapeHtml(shortDate(expiryDate)) + "</span>";
  }

  function renderStock() {
    const query = byId("stock-search").value.trim().toLowerCase();
    const visible = state.stock.filter((item) =>
      [item.item_name, item.quantity].some((value) => String(value || "").toLowerCase().includes(query))
    );
    byId("stock-total-badge").textContent = String(state.stock.length);
    byId("stock-list").innerHTML = visible.length ? visible.map((item) =>
      '<div class="data-row"><div class="item-main"><span class="item-title">' + escapeHtml(item.item_name) +
      '</span><span class="item-subtitle">Quantity: ' + escapeHtml(item.quantity) + "</span>" + expiryMarkup(item.expiry_date) +
      '</div><button class="delete-button" type="button" data-delete="food_stock" data-id="' + escapeHtml(item.id) +
      '" aria-label="Delete ' + escapeHtml(item.item_name) + '" title="Delete">×</button></div>'
    ).join("") : '<div class="empty-state">' + (query ? "No stock items match that search." : "Your food stock is empty for now.") + "</div>";
  }

  function renderShopping() {
    const query = byId("shopping-search").value.trim().toLowerCase();
    const visible = state.shopping.filter((item) =>
      [item.item_name, item.quantity].some((value) => String(value || "").toLowerCase().includes(query))
    );
    byId("shopping-total-badge").textContent = String(state.shopping.length);
    byId("shopping-list").innerHTML = visible.length ? visible.map((item) =>
      '<div class="data-row ' + (item.is_done ? "is-done" : "") + '"><div class="item-main"><span class="item-title">' +
      escapeHtml(item.item_name) + '</span><span class="item-subtitle">' + escapeHtml(item.quantity || "Quantity not set") +
      '</span></div><div class="row-actions"><button class="toggle-button" type="button" data-toggle-shopping="' +
      escapeHtml(item.id) + '" aria-label="' + (item.is_done ? "Mark " + escapeHtml(item.item_name) + " as not done" : "Mark " +
      escapeHtml(item.item_name) + " as done") + '" title="' + (item.is_done ? "Mark not done" : "Mark done") + '">' +
      (item.is_done ? "Undo" : "Done") + '</button><button class="delete-button" type="button" data-delete="shopping_items" data-id="' +
      escapeHtml(item.id) + '" aria-label="Delete ' + escapeHtml(item.item_name) + '" title="Delete">×</button></div></div>'
    ).join("") : '<div class="empty-state">' + (query ? "No shopping items match that search." : "Your shopping list is empty.") + "</div>";
  }

  function renderRecipes() {
    const query = byId("recipe-search").value.trim().toLowerCase();
    const visible = state.recipes.filter((item) =>
      [item.title, item.ingredients, item.steps].some((value) => String(value || "").toLowerCase().includes(query))
    );
    byId("recipe-total-badge").textContent = String(state.recipes.length);
    byId("recipe-list").innerHTML = visible.length ? visible.map((item) =>
      '<div class="data-row recipe-row"><div class="item-main"><span class="item-title">' + escapeHtml(item.title) +
      '</span><span class="recipe-details"><strong>Ingredients</strong>' + escapeHtml(item.ingredients) +
      '<strong>Steps</strong>' + escapeHtml(item.steps) + '</span></div><button class="delete-button" type="button" data-delete="recipes" data-id="' +
      escapeHtml(item.id) + '" aria-label="Delete ' + escapeHtml(item.title) + '" title="Delete">×</button></div>'
    ).join("") : '<div class="empty-state">' + (query ? "No recipes match that search." : "Your recipe collection is waiting for its first favourite.") + "</div>";
  }

  function renderAll() {
    renderDashboard();
    renderExpenses();
    renderStock();
    renderShopping();
    renderRecipes();
  }

  async function withSubmit(form, submitButton, operation) {
    if (state.loading) return;
    state.loading = true;
    submitButton.disabled = true;
    showMessage("", "");
    try {
      await operation();
      form.reset();
      if (form.id === "expense-form") byId("expense-date").value = localDateValue(new Date());
      await loadData();
    } catch (error) {
      showMessage(error.message || "Something went wrong. Please try again.", "error");
    } finally {
      state.loading = false;
      submitButton.disabled = false;
    }
  }

  function bindForm(formId, table, fields, transform) {
    const form = byId(formId);
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const formData = new FormData(form);
      const values = {};
      fields.forEach((field) => { values[field] = formData.get(field); });
      if (transform) transform(values);
      values.user_id = state.user.id;
      withSubmit(form, form.querySelector('button[type="submit"]'), async () => {
        const { error } = await state.client.from(table).insert(values);
        if (error) throw error;
      });
    });
  }

  async function deleteItem(table, id) {
    if (!state.client || !id) return;
    showMessage("", "");
    const { error } = await state.client.from(table).delete().eq("id", id);
    if (error) {
      showMessage("Couldn't delete this item: " + error.message, "error");
      return;
    }
    await loadData();
  }

  function changeView(viewName) {
    document.querySelectorAll(".tab-button").forEach((button) => {
      button.classList.toggle("is-active", button.dataset.view === viewName);
      button.setAttribute("aria-current", button.dataset.view === viewName ? "page" : "false");
    });
    document.querySelectorAll(".content-view").forEach((section) => { section.hidden = section.id !== "view-" + viewName; });
  }

  function bindEvents() {
    byId("auth-form").addEventListener("submit", async (event) => {
      event.preventDefault();
      const action = event.submitter ? event.submitter.value : "login";
      const email = byId("auth-email").value.trim();
      const password = byId("auth-password").value;
      showAuthMessage("", false);
      setAuthBusy(true);
      try {
        if (action === "signup") {
          const { data, error } = await state.client.auth.signUp({ email, password });
          if (error) throw error;
          if (data.session) {
            setAuthenticated(data.session.user);
          } else {
            showAuthMessage("Account created. Check your email and confirm your address before logging in.", false);
          }
        } else {
          const { data, error } = await state.client.auth.signInWithPassword({ email, password });
          if (error) throw error;
          setAuthenticated(data.user);
        }
      } catch (error) {
        showAuthMessage(error.message || "Authentication failed. Please try again.", true);
      } finally {
        setAuthBusy(false);
      }
    });

    byId("logout-button").addEventListener("click", async () => {
      const { error } = await state.client.auth.signOut();
      if (error) showMessage("Couldn't log out: " + error.message, "error");
      else setAuthenticated(null);
    });

    document.querySelectorAll(".tab-button").forEach((button) => button.addEventListener("click", () => changeView(button.dataset.view)));
    document.querySelectorAll("[data-go]").forEach((button) => button.addEventListener("click", () => changeView(button.dataset.go)));
    byId("expense-search").addEventListener("input", renderExpenses);
    byId("stock-search").addEventListener("input", renderStock);
    byId("shopping-search").addEventListener("input", renderShopping);
    byId("recipe-search").addEventListener("input", renderRecipes);

    document.addEventListener("click", (event) => {
      const deleteButton = event.target.closest("[data-delete]");
      if (deleteButton) {
        deleteItem(deleteButton.dataset.delete, deleteButton.dataset.id);
        return;
      }
      const toggleButton = event.target.closest("[data-toggle-shopping]");
      if (toggleButton) {
        const item = state.shopping.find((entry) => String(entry.id) === toggleButton.dataset.toggleShopping);
        if (item) updateShopping(item);
      }
    });

    bindForm("expense-form", "expenses", ["name", "amount", "category", "expense_date"], (values) => {
      values.name = values.name.trim();
      values.amount = Number(values.amount);
    });
    bindForm("stock-form", "food_stock", ["item_name", "quantity", "expiry_date"], (values) => {
      values.item_name = values.item_name.trim();
      values.quantity = values.quantity.trim();
      if (!values.expiry_date) values.expiry_date = null;
    });
    bindForm("shopping-form", "shopping_items", ["item_name", "quantity"], (values) => {
      values.item_name = values.item_name.trim();
      values.quantity = (values.quantity || "").trim();
      values.is_done = false;
    });
    bindForm("recipe-form", "recipes", ["title", "ingredients", "steps"], (values) => {
      values.title = values.title.trim();
      values.ingredients = values.ingredients.trim();
      values.steps = values.steps.trim();
    });
    byId("expense-date").value = localDateValue(new Date());
  }

  async function updateShopping(item) {
    showMessage("", "");
    const { error } = await state.client.from("shopping_items")
      .update({ is_done: !item.is_done }).eq("id", item.id);
    if (error) {
      showMessage("Couldn't update this shopping item: " + error.message, "error");
      return;
    }
    await loadData();
  }

  function initialize() {
    const key = window.SUPABASE_PUBLISHABLE_KEY;
    if (!window.SUPABASE_URL || !key || key === SETUP_KEY) {
      byId("setup-message").textContent = "Setup needed: add your Supabase publishable key to config.js to connect this app. Use only a publishable/anon key, never a secret or service_role key.";
      byId("setup-message").hidden = false;
      byId("auth-view").hidden = true;
      return;
    }
    if (!window.supabase || !window.supabase.createClient) {
      byId("setup-message").textContent = "The Supabase library did not load. Check your connection and reload the page.";
      byId("setup-message").hidden = false;
      return;
    }
    state.client = window.supabase.createClient(window.SUPABASE_URL, key);
    bindEvents();
    state.client.auth.getSession().then(({ data, error }) => {
      if (error) {
        showAuthMessage("Couldn't check your session: " + error.message, true);
        return;
      }
      setAuthenticated(data.session ? data.session.user : null);
    });
    state.client.auth.onAuthStateChange((_event, session) => {
      if (session && (!state.user || state.user.id !== session.user.id)) setAuthenticated(session.user);
      if (!session && state.user) setAuthenticated(null);
    });
  }

  initialize();
}());
