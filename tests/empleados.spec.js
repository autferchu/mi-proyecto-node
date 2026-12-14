import { test, expect, request as playwrightRequest } from '@playwright/test';

const TEST_USERNAME = process.env.ADMIN_USERNAME || 'playwright-test';
const TEST_PASSWORD = process.env.ADMIN_PASSWORD || 'playwright-test-password';

// ----------------------------
// Helper para generar datos únicos
// ----------------------------
function crearEmpleadoValido(overrides = {}) {
  return {
    nombre: 'Fernando',
    apellido: 'Rodriguez',
    email: `fernando_${Date.now()}_${Math.random().toString(36).slice(2)}@test.com`,
    puesto: 'QA Analyst',
    salario: 3200000,
    medico_responsable: 'Dra. Laura Méndez',
    especialidad: 'Cardiología',
    fecha_consulta: '2026-01-15',
    observaciones: 'Control de rutina',
    ...overrides
  };
}

test.beforeEach(async ({ request }) => {
  const response = await request.post('/api/auth/login', {
    data: { username: TEST_USERNAME, password: TEST_PASSWORD }
  });

  expect(response.status()).toBe(200);
});

test('La API requiere iniciar sesión', async () => {
  const anonymousRequest = await playwrightRequest.newContext({
    baseURL: 'http://127.0.0.1:3000'
  });

  try {
    const response = await anonymousRequest.get('/api/empleados');
    expect(response.status()).toBe(401);

    const crossOriginRead = await anonymousRequest.get('/api/empleados', {
      headers: { Origin: 'https://otro-sitio.example' }
    });
    expect(crossOriginRead.status()).toBe(403);

    const crossOriginLogin = await anonymousRequest.post('/api/auth/login', {
      data: { username: TEST_USERNAME, password: TEST_PASSWORD },
      headers: { Origin: 'https://otro-sitio.example' }
    });
    expect(crossOriginLogin.status()).toBe(403);
  } finally {
    await anonymousRequest.dispose();
  }
});

test('El login distingue credenciales incorrectas y permite entrar con las válidas', async () => {
  const authRequest = await playwrightRequest.newContext({
    baseURL: 'http://127.0.0.1:3000'
  });

  try {
    const invalidLogin = await authRequest.post('/api/auth/login', {
      data: { username: TEST_USERNAME, password: 'contraseña-incorrecta' }
    });
    expect(invalidLogin.status()).toBe(401);

    const login = await authRequest.post('/api/auth/login', {
      data: { username: TEST_USERNAME, password: TEST_PASSWORD }
    });
    expect(login.status()).toBe(200);
    expect((await login.json()).authenticated).toBe(true);

    const session = await authRequest.get('/api/auth/session');
    expect((await session.json()).authenticated).toBe(true);

    const employees = await authRequest.get('/api/empleados');
    expect(employees.status()).toBe(200);

    const logout = await authRequest.post('/api/auth/logout');
    expect(logout.status()).toBe(200);

    const revokedSession = await authRequest.get('/api/empleados');
    expect(revokedSession.status()).toBe(401);
  } finally {
    await authRequest.dispose();
  }
});

test.describe('CRUD Empleados', () => {

  test('Crear un empleado correctamente', async ({ request }) => {
    const empleado = crearEmpleadoValido();

    const response = await request.post('/api/empleados', { data: empleado });

    expect(response.status()).toBe(201);

    const body = await response.json();
    expect(body.data.nombre).toBe(empleado.nombre);
    expect(body.data.apellido).toBe(empleado.apellido);
    expect(body.data.email).toBe(empleado.email);
    expect(body.data.puesto).toBe(empleado.puesto);
    expect(body.data.salario).toBe(empleado.salario);
    expect(body.data.medico_responsable).toBe(empleado.medico_responsable);
    expect(body.data.especialidad).toBe(empleado.especialidad);
    expect(body.data.fecha_consulta).toBe(empleado.fecha_consulta);
    expect(body.data.observaciones).toBe(empleado.observaciones);
    expect(body.data).toHaveProperty('id');
  });

  test('Falla si la ficha médica no contiene una especialidad válida', async ({ request }) => {
    const empleado = crearEmpleadoValido({ especialidad: 'Especialidad inexistente' });
    const response = await request.post('/api/empleados', { data: empleado });

    expect(response.status()).toBe(400);
  });

  test('Permite indicar una especialidad personalizada cuando se selecciona Otra', async ({ request }) => {
    const empleado = crearEmpleadoValido({
      especialidad: 'Otra',
      especialidad_otra: 'Medicina del deporte'
    });
    const response = await request.post('/api/empleados', { data: empleado });

    expect(response.status()).toBe(201);
    expect((await response.json()).data.especialidad).toBe('Medicina del deporte');
  });

  test('Falla si la fecha de atención no es una fecha real', async ({ request }) => {
    const empleado = crearEmpleadoValido({ fecha_consulta: '2026-02-31' });
    const response = await request.post('/api/empleados', { data: empleado });

    expect(response.status()).toBe(400);
  });

  test('Obtener un empleado por ID', async ({ request }) => {
    const empleado = crearEmpleadoValido();
    const createResponse = await request.post('/api/empleados', { data: empleado });
    const created = await createResponse.json();

    const getResponse = await request.get(`/api/empleados/${created.data.id}`);
    expect(getResponse.status()).toBe(200);

    const body = await getResponse.json();
    expect(body.data.email).toBe(empleado.email);
  });

  test('Actualizar un empleado existente', async ({ request }) => {
    const empleado = crearEmpleadoValido();
    const createResponse = await request.post('/api/empleados', { data: empleado });
    const created = await createResponse.json();

    const updateResponse = await request.put(`/api/empleados/${created.data.id}`, {
      data: { puesto: 'QA Lead', salario: 3800000 }
    });

    expect(updateResponse.status()).toBe(200);

    const body = await updateResponse.json();
    expect(body.data.puesto).toBe('QA Lead');
    expect(body.data.salario).toBe(3800000);
    expect(body.data.medico_responsable).toBe(empleado.medico_responsable);
    expect(body.data.especialidad).toBe(empleado.especialidad);
  });

  test('Eliminar un empleado existente', async ({ request }) => {
    const empleado = crearEmpleadoValido();
    const createResponse = await request.post('/api/empleados', { data: empleado });
    const created = await createResponse.json();

    const deleteResponse = await request.delete(`/api/empleados/${created.data.id}`);
    expect(deleteResponse.status()).toBe(200);

    // Verificar que ya no existe
    const getResponse = await request.get(`/api/empleados/${created.data.id}`);
    expect(getResponse.status()).toBe(404);
  });

});

test.describe('Casos negativos - Crear empleado', () => {

  test('Falla si faltan campos obligatorios', async ({ request }) => {
    const response = await request.post('/api/empleados', {
      data: { nombre: 'Fernando' }
    });

    expect(response.status()).toBe(400);
  });

  test('Falla con email inválido', async ({ request }) => {
    const empleado = crearEmpleadoValido({ email: 'esto-no-es-un-email' });
    const response = await request.post('/api/empleados', { data: empleado });

    expect(response.status()).toBe(400);
  });

  test('Falla con email duplicado', async ({ request }) => {
    const empleado = crearEmpleadoValido();

    const first = await request.post('/api/empleados', { data: empleado });
    expect(first.status()).toBe(201);

    const second = await request.post('/api/empleados', { data: empleado });
    expect(second.status()).toBe(409);
  });

  test('Falla con salario negativo', async ({ request }) => {
    const empleado = crearEmpleadoValido({ salario: -1000 });
    const response = await request.post('/api/empleados', { data: empleado });

    expect(response.status()).toBe(400);
  });

  test('Falla con salario no numérico', async ({ request }) => {
    const empleado = crearEmpleadoValido({ salario: 'mucho dinero' });
    const response = await request.post('/api/empleados', { data: empleado });

    expect(response.status()).toBe(400);
  });

});

test.describe('Casos negativos - Obtener/Actualizar/Eliminar', () => {

  test('GET con ID inexistente devuelve 404', async ({ request }) => {
    const response = await request.get('/api/empleados/999999999');
    expect(response.status()).toBe(404);
  });

  test('PUT con ID inexistente devuelve 404', async ({ request }) => {
    const response = await request.put('/api/empleados/999999999', {
      data: { puesto: 'QA Lead' }
    });
    expect(response.status()).toBe(404);
  });

  test('DELETE con ID inexistente devuelve 404', async ({ request }) => {
    const response = await request.delete('/api/empleados/999999999');
    expect(response.status()).toBe(404);
  });

});