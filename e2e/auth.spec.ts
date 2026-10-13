import { test, expect } from '@playwright/test';

test.describe('Auth flows', () => {
  test('login page renders without public signup entry points', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('main', { name: /acesso à plataforma/i })).toBeVisible();
    await expect(page.getByRole('heading', { name: /bem-vindo de volta/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /^entrar$/i })).toBeVisible();
    await expect(page.getByRole('tab', { name: /criar conta|cadastro|sign.?up/i })).toHaveCount(0);
    await expect(page.getByRole('textbox', { name: /nome/i })).toHaveCount(0);
    await expect(page.getByText(/peça ao administrador da sua equipe/i)).toBeVisible();
  });

  test('login form validates email format', async ({ page }) => {
    await page.goto('/');
    const emailInput = page.getByRole('textbox', { name: /e-?mail/i });
    await emailInput.fill('notanemail');
    await page.getByRole('button', { name: /entrar|login/i }).click();
    await expect(emailInput).toHaveJSProperty('validity.valid', false);
  });

  test('login email input respects maxLength', async ({ page }) => {
    await page.goto('/');
    const emailInput = page.getByRole('textbox', { name: /e-?mail/i }).first();
    await expect(emailInput).toHaveAttribute('maxlength', '255');
  });

  test('login password input respects maxLength', async ({ page }) => {
    await page.goto('/');
    const passwordInput = page.locator('input[type="password"]').first();
    await expect(passwordInput).toHaveAttribute('maxlength', '200');
  });
});
