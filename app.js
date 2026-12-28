(function () {
  "use strict";

  const SETUP_KEY = "PASTE_YOUR_PUBLISHABLE_KEY_HERE";
  const WEEKLY_FOOD_LIMIT = 1000;
  const state = {
    client: null,
    user: null,
    income: [],
    expenses: [],
    stock: [],
    shopping: [],
    recipes: [],
    editing: null,
    loading: false,
    recoveryMode: false,
    recoveryRequested: false,
    invalidRecoveryLink: false
  };
  const forms = {
    income: {
      table: "income", collection: "income", formId: "income-form",
      fields: ["source", "amount", "income_date", "note"],
      addTitle: "Add income", editTitle: "Edit income", addButton: "Add income", editButton: "Update income",
      added: "Income added.", updated: "Income updated.",
      transform: (values) => {
        values.source = values.source.trim();
        values.amount = Number(values.amount);
        values.note = values.note.trim();
      }
    },
    expenses: {
      table: "expenses", collection: "expenses", formId: "expense-form",
      fields: ["name", "amount", "category", "expense_date"],
      addTitle: "Add an expense", editTitle: "Edit expense", addButton: "Add expense", editButton: "Update expense",
      added: "Expense added.", updated: "Expense updated.",
      transform: (values) => {
        values.name = values.name.trim();
        values.amount = Number(values.amount);
      }
    },
    food_stock: {
      table: "food_stock", collection: "stock", formId: "stock-form",
      fields: ["item_name", "quantity", "expiry_date"],
      addTitle: "Add food stock", editTitle: "Edit food stock", addButton: "Add to stock", editButton: "Update stock",
      added: "Food stock item added.", updated: "Food stock item updated.",
      transform: (values) => {
        values.item_name = values.item_name.trim();
        values.quantity = values.quantity.trim();
        if (!values.expiry_date) values.expiry_date = null;
      }
    },
    shopping_items: {
      table: "shopping_items", collection: "shopping", formId: "shopping-form",
      fields: ["item_name", "quantity"],
      addTitle: "What's running low?", editTitle: "Edit shopping item", addButton: "Add to shopping list", editButton: "Update item",
      added: "Shopping item added.", updated: "Shopping item updated.",
      transform: (values, record) => {
        values.item_name = values.item_name.trim();
        values.quantity = values.quantity.trim();
        values.is_done = record ? record.is_done : false;
      }
    },
    recipes: {
      table: "recipes", collection: "recipes", formId: "recipe-form",
      fields: ["title", "ingredients", "steps"],
      addTitle: "Add a recipe", editTitle: "Edit recipe", addButton: "Save recipe", editButton: "Update recipe",
      added: "Recipe saved.", updated: "Recipe updated.",
      transform: (values) => {
        values.title = values.title.trim();
        values.ingredients = values.ingredients.trim();
        values.steps = values.steps.trim();
      }
    }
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
    element.className = "notice" + (type === "info" ? " notice-info" : type === "success" ? " notice-success" : "");
    element.hidden = !message;
  }

  function showAuthMessage(message, isError) {
    const element = byId("auth-message");
    element.textContent = message || "";
    element.classList.toggle("error", Boolean(isError));
  }

  function showResetPasswordMessage(message, isError) {
    const element = byId("reset-password-message");
    element.textContent = message || "";
    element.classList.toggle("error", Boolean(isError));
  }

  function setAuthBusy(isBusy) {
    byId("login-button").disabled = isBusy;
    byId("signup-button").disabled = isBusy;
    byId("login-button").textContent = isBusy ? "Please wait…" : "Log in";
    byId("signup-button").textContent = isBusy ? "Please wait…" : "Create account";
  }

  function showRecoveryForm(user) {
    state.user = user || null;
    state.recoveryMode = true;
    state.recoveryRequested = true;
    state.invalidRecoveryLink = false;
    byId("auth-view").hidden = true;
    byId("reset-password-view").hidden = false;
    byId("app-view").hidden = true;
    byId("user-bar").hidden = true;
    byId("global-message").hidden = true;
    showResetPasswordMessage("", false);
  }

  function showExpiredRecoveryLink() {
    state.user = null;
    state.recoveryMode = false;
    state.recoveryRequested = false;
    state.invalidRecoveryLink = true;
    byId("auth-view").hidden = false;
    byId("reset-password-view").hidden = true;
    byId("app-view").hidden = true;
    byId("user-bar").hidden = true;
    byId("user-email").textContent = "";
    byId("global-message").hidden = true;
    showAuthMessage("This password reset link is invalid or has expired. Request a new reset email and try again.", true);
  }

  async function setAuthenticated(user) {
    state.user = user || null;
    state.recoveryMode = false;
    state.recoveryRequested = false;
    state.invalidRecoveryLink = false;
    byId("auth-view").hidden = Boolean(user);
    byId("reset-password-view").hidden = true;
    byId("app-view").hidden = !user;
    byId("user-bar").hidden = !user;
    byId("user-email").textContent = user ? user.email || "" : "";
    byId("global-message").hidden = true;
    if (user) {
      byId("today-label").textContent = new Intl.DateTimeFormat("en-IN", {
        weekday: "short", day: "numeric", month: "short"
      }).format(new Date());
      return loadData();
    } else {
      state.editing = null;
      Object.keys(forms).forEach((table) => resetForm(forms[table]));
      state.income = [];
      state.expenses = [];
      state.stock = [];
      state.shopping = [];
      state.recipes = [];
      return false;
    }
  }

  async function loadData(keepMessage) {
    if (!state.client || !state.user) return false;
    state.loading = true;
    byId("loading-indicator").hidden = false;
    if (!keepMessage) showMessage("", "");
    try {
      const results = await Promise.all([
        state.client.from("income").select("*").order("income_date", { ascending: false }),
        state.client.from("expenses").select("*").order("expense_date", { ascending: false }),
        state.client.from("food_stock").select("*").order("created_at", { ascending: false }),
        state.client.from("shopping_items").select("*").order("created_at", { ascending: false }),
        state.client.from("recipes").select("*").order("created_at", { ascending: false })
      ]);
      const names = ["income", "expenses", "food stock", "shopping list", "recipes"];
      const failed = results.findIndex((result) => result.error);
      if (failed !== -1) {
        showMessage("Couldn't load " + names[failed] + ": " + results[failed].error.message, "error");
        return false;
      }
      state.income = results[0].data || [];
      state.expenses = results[1].data || [];
      state.stock = results[2].data || [];
      state.shopping = results[3].data || [];
      state.recipes = results[4].data || [];
      renderAll();
      return true;
    } catch (error) {
      showMessage("Couldn't load your hostel data: " + (error.message || "Please try again."), "error");
      return false;
    } finally {
      state.loading = false;
      byId("loading-indicator").hidden = true;
    }
  }

  function renderDashboard() {
    const incomeTotal = state.income.reduce((total, item) => total + (Number(item.amount) || 0), 0);
    const expensesTotal = state.expenses.reduce((total, item) => total + (Number(item.amount) || 0), 0);
    const balance = incomeTotal - expensesTotal;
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
    byId("total-income").textContent = money(incomeTotal);
    byId("total-expenses").textContent = money(expensesTotal);
    byId("current-balance").textContent = money(balance);
    byId("current-balance").classList.toggle("negative", balance < 0);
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

  function actionButtons(table, item) {
    const label = item.source || item.name || item.item_name || item.title;
    return '<button class="edit-button" type="button" data-edit="' + escapeHtml(table) + '" data-id="' + escapeHtml(item.id) +
      '" aria-label="Edit ' + escapeHtml(label) + '" title="Edit">Edit</button>' +
      '<button class="delete-button" type="button" data-delete="' + escapeHtml(table) + '" data-id="' + escapeHtml(item.id) +
      '" aria-label="Delete ' + escapeHtml(label) + '" title="Delete">×</button>';
  }

  function renderIncome() {
    const query = byId("income-search").value.trim().toLowerCase();
    const visible = state.income.filter((item) =>
      [item.source, item.note, item.income_date].some((value) => String(value || "").toLowerCase().includes(query))
    );
    byId("income-total-badge").textContent = String(state.income.length);
    byId("income-list").innerHTML = visible.length ? visible.map((item) =>
      '<div class="data-row"><div class="item-main"><span class="item-title">' + escapeHtml(item.source) +
      '</span><span class="item-subtitle">' + escapeHtml(shortDate(item.income_date)) +
      (item.note ? " · " + escapeHtml(item.note) : "") + '</span></div><div class="row-trailing"><span class="item-amount">' +
      escapeHtml(money(item.amount)) + '</span><div class="row-actions">' + actionButtons("income", item) +
      "</div></div></div>"
    ).join("") : '<div class="empty-state">' + (query ? "No income records match that search." : "No income recorded yet.") + "</div>";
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
      '</span><div class="row-actions">' + actionButtons("expenses", item) + "</div></div></div>"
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
      '</div><div class="row-actions">' + actionButtons("food_stock", item) + "</div></div>"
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
      (item.is_done ? "Undo" : "Done") + "</button>" + actionButtons("shopping_items", item) + "</div></div>"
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
      '<strong>Steps</strong>' + escapeHtml(item.steps) + '</span></div><div class="row-actions">' +
      actionButtons("recipes", item) + "</div></div>"
    ).join("") : '<div class="empty-state">' + (query ? "No recipes match that search." : "Your recipe collection is waiting for its first favourite.") + "</div>";
  }

  function renderAll() {
    renderDashboard();
    renderIncome();
    renderExpenses();
    renderStock();
    renderShopping();
    renderRecipes();
  }

  function setFormMode(config, isEditing) {
    const form = byId(config.formId);
    form.querySelector("h3").textContent = isEditing ? config.editTitle : config.addTitle;
    form.querySelector('button[type="submit"]').textContent = isEditing ? config.editButton : config.addButton;
    form.querySelector(".cancel-edit").hidden = !isEditing;
  }

  function resetForm(config) {
    const form = byId(config.formId);
    form.reset();
    if (config.table === "income") byId("income-date").value = localDateValue(new Date());
    if (config.table === "expenses") byId("expense-date").value = localDateValue(new Date());
    setFormMode(config, false);
    if (state.editing && state.editing.table === config.table) state.editing = null;
  }

  function cancelEdit(table, announce) {
    const config = forms[table];
    if (!config) return;
    if (state.editing && state.editing.table !== table) return;
    resetForm(config);
    if (announce !== false) showMessage("Edit cancelled.", "info");
  }

  function startEdit(table, id) {
    const config = forms[table];
    if (!config || state.loading) return;
    const record = state[config.collection].find((item) => String(item.id) === String(id));
    if (!record) {
      showMessage("This record is no longer available. Refresh the list and try again.", "error");
      return;
    }
    if (state.editing && state.editing.table !== table) cancelEdit(state.editing.table, false);
    const form = byId(config.formId);
    config.fields.forEach((field) => {
      const input = form.elements.namedItem(field);
      if (input) input.value = record[field] == null ? "" : String(record[field]);
    });
    state.editing = { table, id: record.id };
    setFormMode(config, true);
    showMessage("Editing " + (record.source || record.name || record.item_name || record.title) + ". Update the form or cancel.", "info");
    form.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function submitForm(config, form) {
    if (state.loading || !state.user) return;
    const formData = new FormData(form);
    const values = {};
    config.fields.forEach((field) => { values[field] = formData.get(field); });
    const isEditing = Boolean(state.editing && state.editing.table === config.table);
    const record = isEditing
      ? state[config.collection].find((item) => String(item.id) === String(state.editing.id)) : null;
    if (isEditing && !record) {
      showMessage("This record is no longer available. Refresh the list and try again.", "error");
      return;
    }
    config.transform(values, record);
    values.user_id = state.user.id;

    const button = form.querySelector('button[type="submit"]');
    const cancelButton = form.querySelector(".cancel-edit");
    state.loading = true;
    button.disabled = true;
    cancelButton.disabled = true;
    showMessage(isEditing ? "Updating…" : "Saving…", "info");
    try {
      const request = isEditing
        ? state.client.from(config.table).update(values).eq("id", record.id)
        : state.client.from(config.table).insert(values);
      const { error } = await request;
      if (error) throw error;
      resetForm(config);
      const loaded = await loadData(true);
      if (loaded) showMessage(isEditing ? config.updated : config.added, "success");
    } catch (error) {
      showMessage(error.message || "Couldn't save this record. Please try again.", "error");
    } finally {
      state.loading = false;
      button.disabled = false;
      cancelButton.disabled = false;
    }
  }

  async function runItemMutation(status, success, operation) {
    if (state.loading) return;
    state.loading = true;
    showMessage(status, "info");
    try {
      const { error } = await operation();
      if (error) throw error;
      const loaded = await loadData(true);
      if (loaded) showMessage(success, "success");
    } catch (error) {
      showMessage(error.message || "Couldn't update this record. Please try again.", "error");
    } finally {
      state.loading = false;
    }
  }

  function bindEvents() {
    byId("auth-form").addEventListener("submit", async (event) => {
      event.preventDefault();
      const action = event.submitter ? event.submitter.value : "login";
      const email = byId("auth-email").value.trim();
      const password = byId("auth-password").value;
      state.invalidRecoveryLink = false;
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

    byId("forgot-password-button").addEventListener("click", async () => {
      const email = byId("auth-email").value.trim();
      showAuthMessage("", false);
      if (!email) {
        showAuthMessage("Enter your email address above before requesting a reset link.", true);
        byId("auth-email").focus();
        return;
      }

      const button = byId("forgot-password-button");
      button.disabled = true;
      button.textContent = "Sending reset link…";
      try {
        const { error } = await state.client.auth.resetPasswordForEmail(email, {
          redirectTo: getResetRedirectUrl()
        });
        if (error) throw error;
        showAuthMessage("If an account exists for this email, a password reset link has been sent.", false);
      } catch (error) {
        showAuthMessage("Couldn't send the reset email: " + (error.message || "Please try again."), true);
      } finally {
        button.disabled = false;
        button.textContent = "Forgot password?";
      }
    });

    byId("reset-password-form").addEventListener("submit", async (event) => {
      event.preventDefault();
      const password = byId("new-password").value;
      const confirmation = byId("confirm-password").value;
      showResetPasswordMessage("", false);
      if (password.length < 6 || confirmation.length < 6) {
        showResetPasswordMessage("Both passwords must be at least 6 characters long.", true);
        return;
      }
      if (password !== confirmation) {
        showResetPasswordMessage("The passwords do not match. Please check both fields.", true);
        return;
      }

      const button = byId("update-password-button");
      button.disabled = true;
      button.textContent = "Updating password…";
      try {
        const { data, error } = await state.client.auth.updateUser({ password });
        if (error) throw error;
        const loaded = await setAuthenticated(data.user || state.user);
        byId("reset-password-form").reset();
        if (loaded) {
          showMessage("Password updated successfully. You're now signed in.", "success");
        } else {
          const loadError = byId("global-message").textContent;
          showMessage("Password updated, but your dashboard could not load. " + loadError, "error");
        }
      } catch (error) {
        if (state.recoveryMode && isExpiredRecoveryError(error)) {
          showExpiredRecoveryLink();
        } else {
          showResetPasswordMessage(error.message || "Couldn't update your password. Please try again.", true);
        }
      } finally {
        button.disabled = false;
        button.textContent = "Update password";
      }
    });

    byId("logout-button").addEventListener("click", async () => {
      const { error } = await state.client.auth.signOut();
      if (error) showMessage("Couldn't log out: " + error.message, "error");
      else setAuthenticated(null);
    });

    document.querySelectorAll(".tab-button").forEach((button) => button.addEventListener("click", () => changeView(button.dataset.view)));
    document.querySelectorAll("[data-go]").forEach((button) => button.addEventListener("click", () => changeView(button.dataset.go)));
    byId("income-search").addEventListener("input", renderIncome);
    byId("expense-search").addEventListener("input", renderExpenses);
    byId("stock-search").addEventListener("input", renderStock);
    byId("shopping-search").addEventListener("input", renderShopping);
    byId("recipe-search").addEventListener("input", renderRecipes);

    document.querySelectorAll(".cancel-edit").forEach((button) => {
      button.addEventListener("click", () => cancelEdit(button.dataset.cancelEdit));
    });
    document.addEventListener("click", (event) => {
      const editButton = event.target.closest("[data-edit]");
      if (editButton) {
        startEdit(editButton.dataset.edit, editButton.dataset.id);
        return;
      }
      const deleteButton = event.target.closest("[data-delete]");
      if (deleteButton) {
        runItemMutation("Deleting…", "Record deleted.", () =>
          state.client.from(deleteButton.dataset.delete).delete().eq("id", deleteButton.dataset.id)
        );
        return;
      }
      const toggleButton = event.target.closest("[data-toggle-shopping]");
      if (toggleButton) {
        const item = state.shopping.find((entry) => String(entry.id) === toggleButton.dataset.toggleShopping);
        if (item) runItemMutation("Updating shopping item…", "Shopping item updated.", () =>
          state.client.from("shopping_items").update({ is_done: !item.is_done }).eq("id", item.id)
        );
      }
    });

    Object.keys(forms).forEach((table) => {
      const config = forms[table];
      const form = byId(config.formId);
      form.addEventListener("submit", (event) => {
        event.preventDefault();
        submitForm(config, form);
      });
    });
    byId("income-date").value = localDateValue(new Date());
    byId("expense-date").value = localDateValue(new Date());
  }

  function changeView(viewName) {
    document.querySelectorAll(".tab-button").forEach((button) => {
      button.classList.toggle("is-active", button.dataset.view === viewName);
      button.setAttribute("aria-current", button.dataset.view === viewName ? "page" : "false");
    });
    document.querySelectorAll(".content-view").forEach((section) => { section.hidden = section.id !== "view-" + viewName; });
  }

  function getResetRedirectUrl() {
    const url = new URL(window.location.href);
    url.search = "";
    url.hash = "";
    return url.toString();
  }

  function readRecoveryLinkState() {
    const url = new URL(window.location.href);
    const hashParams = new URLSearchParams(url.hash.replace(/^#/, ""));
    const params = [url.searchParams, hashParams];
    return {
      requested: params.some((search) => search.get("type") === "recovery"),
      invalid: params.some((search) =>
        search.has("error") || search.has("error_code") || search.has("error_description")
      )
    };
  }

  function isExpiredRecoveryError(error) {
    const message = String(error.message || "").toLowerCase();
    const code = String(error.code || "").toLowerCase();
    return error.status === 401 || /expired|invalid.*(token|link)|token.*(expired|invalid)|session.*missing|missing.*session|otp/.test(message + " " + code);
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
    const recoveryLink = readRecoveryLinkState();
    state.recoveryRequested = recoveryLink.requested;
    state.invalidRecoveryLink = recoveryLink.invalid;
    state.client = window.supabase.createClient(window.SUPABASE_URL, key);
    bindEvents();
    if (state.invalidRecoveryLink) showExpiredRecoveryLink();
    state.client.auth.getSession().then(({ data, error }) => {
      if (error) {
        if (state.recoveryRequested || state.invalidRecoveryLink) {
          showExpiredRecoveryLink();
        } else {
          showAuthMessage("Couldn't check your session: " + error.message, true);
        }
        return;
      }
      if (state.invalidRecoveryLink) {
        showExpiredRecoveryLink();
        return;
      }
      if (state.recoveryRequested) {
        if (data.session) showRecoveryForm(data.session.user);
        else showExpiredRecoveryLink();
        return;
      }
      setAuthenticated(data.session ? data.session.user : null);
    });
    state.client.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY") {
        if (session && !state.invalidRecoveryLink) showRecoveryForm(session.user);
        else showExpiredRecoveryLink();
        return;
      }
      if (state.invalidRecoveryLink) return;
      if (state.recoveryMode && !session) {
        showExpiredRecoveryLink();
        return;
      }
      if (session && (!state.user || state.user.id !== session.user.id)) setAuthenticated(session.user);
      if (!session && state.user) setAuthenticated(null);
    });
  }

  initialize();
}());
