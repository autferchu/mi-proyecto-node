import { test, expect } from '@playwright/test';

const username = process.env.ADMIN_USERNAME || 'playwright-test';
const password = process.env.ADMIN_PASSWORD || 'playwright-test-password';

test('Smoke: login, alta, edición y baja de un empleado desde el panel', async ({ page }) => {
  await page.goto('/');

  await expect(page.getByRole('dialog', { name: /bienvenido/i })).toBeVisible();
  await page.locator('#login-username').fill(username);
  await page.locator('#login-password').fill(password);
  await page.getByRole('button', { name: /ingresar/i }).click();

  await expect(page.getByRole('dialog', { name: /bienvenido/i })).toBeHidden();
  await expect(page.locator('#connection-label')).toHaveText('Sistema conectado');
  await expect(page.locator('#employee-count')).toHaveText(/^\d+$/);
  await expect(page.getByRole('heading', { name: /directorio/i })).toBeVisible();

  const initialCount = Number(await page.locator('#employee-count').textContent());
  const uniqueId = Date.now();
  const employee = {
    nombre: 'Playwright',
    apellido: 'Prueba',
    email: `playwright-smoke-${uniqueId}@test.com`,
    puesto: 'QA Smoke Tester',
    salario: '123456'
  };
  const fullName = `${employee.nombre} ${employee.apellido}`;

  await page.locator('#nombre').fill(employee.nombre);
  await page.locator('#apellido').fill(employee.apellido);
  await page.locator('#email').fill(employee.email);
  await page.locator('#puesto').fill(employee.puesto);
  await page.locator('#salario').fill(employee.salario);
  await page.locator('#medico_responsable').fill('Dra. Laura Méndez');
  await page.locator('#especialidad').selectOption('Cardiología');
  await page.locator('#fecha_consulta').fill('2026-01-15');
  await page.locator('#observaciones').fill('Control de rutina');
  await page.locator('#submit-button').click();

  const employeeRow = page.locator('#employee-rows tr').filter({ hasText: employee.email });
  await expect(employeeRow).toBeVisible();
  await expect(page.locator('#notice')).toHaveText('La persona se agregó al equipo.');
  await expect(page.locator('#employee-count')).toHaveText(String(initialCount + 1));

  await employeeRow.getByRole('button', { name: `Editar a ${fullName}` }).click();
  await expect(page.locator('#form-title')).toHaveText('Editar persona');
  await page.locator('#puesto').fill('QA Automation Lead');
  await page.locator('#salario').fill('234567');
  await page.locator('#submit-button').click();

  await expect(employeeRow).toContainText('QA Automation Lead');
  await expect(employeeRow).toContainText(/234\.567,00/);
  await expect(page.locator('#notice')).toHaveText('Los cambios se guardaron correctamente.');

  page.once('dialog', (dialog) => dialog.accept());
  await employeeRow.getByRole('button', { name: `Eliminar a ${fullName}` }).click();

  await expect(employeeRow).toHaveCount(0);
  await expect(page.locator('#notice')).toHaveText(`${fullName} fue eliminado del equipo.`);
  await expect(page.locator('#employee-count')).toHaveText(String(initialCount));
});
