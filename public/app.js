const employeeForm = document.querySelector("#employee-form");
const employeeRows = document.querySelector("#employee-rows");
const notice = document.querySelector("#notice");
const searchInput = document.querySelector("#search-input");
const submitButton = document.querySelector("#submit-button");
const cancelButton = document.querySelector("#cancel-button");
const medicalFields = document.querySelector("#medical-fields");
const specialtySelect = document.querySelector("#especialidad");
const otherSpecialtyField = document.querySelector("#especialidad-otra-field");
const otherSpecialtyInput = document.querySelector("#especialidad_otra");
const refreshButton = document.querySelector("#refresh-button");
const connectionStatus = document.querySelector("#connection-status");
const connectionLabel = document.querySelector("#connection-label");
const directoryFooterText = document.querySelector("#directory-footer-text");
const visibleCount = document.querySelector("#visible-count");
const employeeCount = document.querySelector("#employee-count");
const payrollTotal = document.querySelector("#payroll-total");
const appShell = document.querySelector("#app-shell");
const loginOverlay = document.querySelector("#login-overlay");
const loginForm = document.querySelector("#login-form");
const loginUsername = document.querySelector("#login-username");
const loginPassword = document.querySelector("#login-password");
const loginError = document.querySelector("#login-error");
const loginSubmit = document.querySelector("#login-submit");
const logoutButton = document.querySelector("#logout-button");

const currencyFormatter = new Intl.NumberFormat("es-AR", {
  style: "currency",
  currency: "ARS",
  maximumFractionDigits: 2
});

let employees = [];
let editingId = null;
let isSaving = false;
let isLoggingIn = false;

function showLogin(message = "") {
  loginOverlay.hidden = false;
  appShell.inert = true;
  appShell.setAttribute("aria-hidden", "true");
  logoutButton.hidden = true;
  loginError.textContent = message;
  loginError.classList.toggle("is-visible", Boolean(message));
  requestAnimationFrame(() => loginUsername.focus());
}

function hideLogin() {
  loginOverlay.hidden = true;
  appShell.inert = false;
  appShell.removeAttribute("aria-hidden");
  logoutButton.hidden = false;
  loginError.textContent = "";
  loginError.classList.remove("is-visible");
}

function showNotice(message, isError = false) {
  notice.textContent = message;
  notice.classList.toggle("is-error", isError);
}

async function requestJson(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: {
      Accept: "application/json",
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...options.headers
    }
  });

  const body = await response.json().catch(() => ({}));
  if (response.status === 401) showLogin("Tu sesión venció. Ingresá nuevamente para continuar.");
  if (!response.ok) {
    throw new Error(body.error || body.message || `Error del servidor (${response.status})`);
  }

  return body;
}

function setConnectionStatus(online) {
  connectionStatus.classList.toggle("is-online", online);
  connectionStatus.classList.toggle("is-offline", !online);
  connectionLabel.textContent = online ? "Sistema conectado" : "Sin conexión";
}

async function checkConnection() {
  try {
    await requestJson("/health");
    setConnectionStatus(true);
  } catch {
    setConnectionStatus(false);
  }
}

function makeTableMessage(message) {
  const row = document.createElement("tr");
  const cell = document.createElement("td");
  cell.className = "table-message";
  cell.colSpan = 4;
  cell.textContent = message;
  row.append(cell);
  return row;
}

function getFilteredEmployees() {
  const search = searchInput.value.trim().toLocaleLowerCase("es");
  if (!search) return employees;

  return employees.filter((employee) =>
    [employee.nombre, employee.apellido, employee.email, employee.puesto]
      .some((value) => String(value ?? "").toLocaleLowerCase("es").includes(search))
  );
}

function makeEmployeeRow(employee) {
  const row = document.createElement("tr");
  const personCell = document.createElement("td");
  const person = document.createElement("div");
  person.className = "person-cell";

  const avatar = document.createElement("span");
  avatar.className = "avatar";
  avatar.setAttribute("aria-hidden", "true");
  avatar.textContent = `${employee.nombre?.[0] || ""}${employee.apellido?.[0] || ""}`.toLocaleUpperCase("es");

  const personDetails = document.createElement("div");
  const name = document.createElement("p");
  name.className = "person-name";
  name.textContent = `${employee.nombre} ${employee.apellido}`;
  const email = document.createElement("p");
  email.className = "person-email";
  email.textContent = employee.email;
  personDetails.append(name, email);
  person.append(avatar, personDetails);
  personCell.append(person);

  const roleCell = document.createElement("td");
  roleCell.textContent = employee.puesto;

  const salaryCell = document.createElement("td");
  salaryCell.className = "salary-cell";
  salaryCell.textContent = currencyFormatter.format(Number(employee.salario));

  const actionsCell = document.createElement("td");
  const actions = document.createElement("div");
  actions.className = "row-actions";

  const editButton = document.createElement("button");
  editButton.className = "icon-button";
  editButton.type = "button";
  editButton.setAttribute("aria-label", `Editar a ${employee.nombre} ${employee.apellido}`);
  editButton.title = "Editar";
  editButton.textContent = "✎";
  editButton.addEventListener("click", () => startEditing(employee));

  const deleteButton = document.createElement("button");
  deleteButton.className = "icon-button delete-button";
  deleteButton.type = "button";
  deleteButton.setAttribute("aria-label", `Eliminar a ${employee.nombre} ${employee.apellido}`);
  deleteButton.title = "Eliminar";
  deleteButton.textContent = "×";
  deleteButton.addEventListener("click", () => deleteEmployee(employee));

  actions.append(editButton, deleteButton);
  actionsCell.append(actions);
  row.append(personCell, roleCell, salaryCell, actionsCell);
  return row;
}

function renderEmployees() {
  const filteredEmployees = getFilteredEmployees();
  employeeRows.replaceChildren();

  if (filteredEmployees.length === 0) {
    employeeRows.append(makeTableMessage(
      employees.length === 0
        ? "Todavía no hay personas en el equipo. Agregá la primera con el formulario."
        : "No encontramos personas con esa búsqueda."
    ));
  } else {
    employeeRows.append(...filteredEmployees.map(makeEmployeeRow));
  }

  visibleCount.textContent = String(filteredEmployees.length);
  employeeCount.textContent = String(employees.length);
  const totalPayroll = employees.reduce((total, employee) => total + Number(employee.salario || 0), 0);
  payrollTotal.textContent = currencyFormatter.format(totalPayroll);
  directoryFooterText.textContent = employees.length === 1
    ? "1 persona en el directorio"
    : `${employees.length} personas en el directorio`;
}

async function loadEmployees() {
  refreshButton.disabled = true;
  directoryFooterText.textContent = "Actualizando directorio...";

  try {
    const result = await requestJson("/api/empleados");
    employees = Array.isArray(result.data) ? result.data : [];
    renderEmployees();
    setConnectionStatus(true);
    if (notice.classList.contains("is-error")) showNotice("");
  } catch (error) {
    setConnectionStatus(false);
    employeeRows.replaceChildren(makeTableMessage("No pudimos cargar el directorio."));
    directoryFooterText.textContent = "No se pudo actualizar";
    showNotice(error.message, true);
  } finally {
    refreshButton.disabled = false;
  }
}

async function checkSession() {
  try {
    const result = await requestJson("/api/auth/session");
    if (result.authenticated) {
      hideLogin();
      await loadEmployees();
      return;
    }

    showLogin();
  } catch (error) {
    showLogin(error.message);
  }
}

async function login(event) {
  event.preventDefault();
  if (isLoggingIn) return;

  isLoggingIn = true;
  loginSubmit.disabled = true;
  loginError.textContent = "";
  loginError.classList.remove("is-visible");

  try {
    await requestJson("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({
        username: loginUsername.value,
        password: loginPassword.value
      })
    });
    loginForm.reset();
    hideLogin();
    showNotice("");
    await loadEmployees();
  } catch (error) {
    loginError.textContent = error.message;
    loginError.classList.add("is-visible");
    loginPassword.select();
  } finally {
    isLoggingIn = false;
    loginSubmit.disabled = false;
  }
}

async function logout() {
  logoutButton.disabled = true;
  try {
    await requestJson("/api/auth/logout", { method: "POST" });
    employees = [];
    renderEmployees();
    resetForm();
    showNotice("");
    showLogin();
  } catch (error) {
    showNotice(error.message, true);
  } finally {
    logoutButton.disabled = false;
  }
}

function startEditing(employee) {
  editingId = employee.id;
  medicalFields.hidden = true;
  medicalFields.disabled = true;
  employeeForm.elements.nombre.value = employee.nombre;
  employeeForm.elements.apellido.value = employee.apellido;
  employeeForm.elements.email.value = employee.email;
  employeeForm.elements.puesto.value = employee.puesto;
  employeeForm.elements.salario.value = employee.salario;
  document.querySelector("#form-title").textContent = "Editar persona";
  document.querySelector("#form-description").textContent = "Actualizá la información de esta persona.";
  submitButton.innerHTML = 'Guardar cambios <span aria-hidden="true">→</span>';
  cancelButton.hidden = false;
  showNotice("");
  document.querySelector("#nombre").focus();
}

function resetForm() {
  employeeForm.reset();
  medicalFields.hidden = false;
  medicalFields.disabled = false;
  otherSpecialtyField.hidden = true;
  otherSpecialtyInput.disabled = true;
  otherSpecialtyInput.required = false;
  const today = new Date();
  employeeForm.elements.fecha_consulta.value = [
    today.getFullYear(),
    String(today.getMonth() + 1).padStart(2, "0"),
    String(today.getDate()).padStart(2, "0")
  ].join("-");
  editingId = null;
  document.querySelector("#form-title").textContent = "Sumar una persona";
  document.querySelector("#form-description").textContent = "Completá los datos para agregarla al equipo.";
  submitButton.innerHTML = 'Agregar persona <span aria-hidden="true">→</span>';
  cancelButton.hidden = true;
}

function updateOtherSpecialtyField() {
  const isOther = specialtySelect.value === "Otra";
  otherSpecialtyField.hidden = !isOther;
  otherSpecialtyInput.disabled = !isOther;
  otherSpecialtyInput.required = isOther;
  if (!isOther) otherSpecialtyInput.value = "";
}

async function saveEmployee(event) {
  event.preventDefault();
  if (isSaving) return;

  const formData = new FormData(employeeForm);
  const employee = Object.fromEntries(formData.entries());
  employee.salario = Number(employee.salario);
  const currentEditingId = editingId;

  isSaving = true;
  submitButton.disabled = true;
  showNotice("");

  try {
    await requestJson(
      currentEditingId === null ? "/api/empleados" : `/api/empleados/${encodeURIComponent(currentEditingId)}`,
      {
        method: currentEditingId === null ? "POST" : "PUT",
        body: JSON.stringify(employee)
      }
    );
    resetForm();
    showNotice(currentEditingId === null ? "La persona se agregó al equipo." : "Los cambios se guardaron correctamente.");
    await loadEmployees();
  } catch (error) {
    showNotice(error.message, true);
  } finally {
    isSaving = false;
    submitButton.disabled = false;
  }
}

async function deleteEmployee(employee) {
  const confirmed = window.confirm(`¿Querés eliminar a ${employee.nombre} ${employee.apellido}?`);
  if (!confirmed) return;

  try {
    await requestJson(`/api/empleados/${encodeURIComponent(employee.id)}`, { method: "DELETE" });
    if (String(editingId) === String(employee.id)) resetForm();
    showNotice(`${employee.nombre} ${employee.apellido} fue eliminado del equipo.`);
    await loadEmployees();
  } catch (error) {
    showNotice(error.message, true);
  }
}

employeeForm.addEventListener("submit", saveEmployee);
specialtySelect.addEventListener("change", updateOtherSpecialtyField);
loginForm.addEventListener("submit", login);
logoutButton.addEventListener("click", logout);
cancelButton.addEventListener("click", () => {
  resetForm();
  showNotice("");
});
refreshButton.addEventListener("click", () => {
  checkConnection();
  checkSession();
});
searchInput.addEventListener("input", renderEmployees);
document.addEventListener("keydown", (event) => {
  if (event.key === "/" && !["INPUT", "TEXTAREA"].includes(document.activeElement.tagName)) {
    event.preventDefault();
    searchInput.focus();
  }
  if (event.key === "Escape" && document.activeElement === searchInput) {
    searchInput.value = "";
    renderEmployees();
    searchInput.blur();
  }
});

resetForm();
checkConnection();
checkSession();
