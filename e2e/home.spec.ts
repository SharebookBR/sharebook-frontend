import { test, expect, Page } from '@playwright/test';

test('home page carrega com o título e o header do ShareBook', async ({ page }) => {
  await page.goto('/');

  await expect(page).toHaveTitle(/ShareBook/);
  await expect(page.locator('app-header')).toBeVisible();
  await expect(page.locator('app-footer')).toBeVisible();
});

test('rota inexistente mostra a página de não encontrado', async ({ page }) => {
  // ng serve (dev server client-side) sempre responde 200 e deixa o router
  // do Angular decidir o conteúdo - o 404 HTTP real só existe no SSR
  // (validado à parte via curl contra o servidor Node). Aqui validamos
  // o conteúdo renderizado, não o status HTTP.
  await page.goto('/rota-que-nao-existe-xyz');

  await expect(page.locator('body')).toContainText(/não encontrada/i);
});

test('página de registro renderiza o formulário com reCAPTCHA', async ({ page }) => {
  await page.goto('/register');
  await completeAccountStep(page);
  await page.getByRole('button', { name: 'Continuar', exact: true }).click();
  await completeAddressStep(page);
  await page.getByRole('button', { name: 'Continuar', exact: true }).click();

  await expect(page.locator('app-form form')).toBeVisible();
  // Verifica presença, não visibilidade: o widget do reCAPTCHA só ganha
  // tamanho depois que o script externo do Google carrega e chama
  // grecaptcha.render() - fora do nosso controle e pode estar bloqueado
  // em ambientes de rede restrita (sandboxes de CI, por exemplo).
  await expect(page.locator('re-captcha')).toBeAttached();
});

test('cadastro só mostra erros dos campos da etapa visível', async ({ page }) => {
  await page.goto('/register');
  await completeAccountStep(page);

  await page.getByRole('button', { name: 'Continuar', exact: true }).click();

  await expect(page.locator('#postalCode')).toBeVisible();
  await expect(page.locator('.registration-form__validation')).toHaveCount(0);
  await expect(page.locator('body')).not.toContainText('Confira: CEP');
});

test('confirmação de e-mail confirma o envio e segura o reenvio por 30 segundos', async ({ page }) => {
  await page.route('**/Account/ResendEmailConfirmation', async route => {
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({ successMessage: 'Código enviado para o seu e-mail.' }),
    });
  });
  await page.goto('/confirmar-email');
  await page.locator('#confirmation-email').fill('raffa+confirmacao@example.com');

  const sendButton = page.locator('.email-confirmation__card button').first();
  await sendButton.click();

  await expect(page.locator('.email-confirmation__send-feedback')).toHaveText('Código enviado para o seu e-mail.');
  await expect(sendButton).toBeDisabled();
  await expect(sendButton).toHaveText('Enviar outro código (30s)');
  await page.waitForTimeout(1000);
  await expect(sendButton).toHaveText('Enviar outro código (29s)');
});

test('confirmação cria a sessão e leva a pessoa para a vitrine', async ({ page }) => {
  await page.route('**/Account/ResendEmailConfirmation', async route => {
    await route.fulfill({ contentType: 'application/json', body: JSON.stringify({ successMessage: 'Código enviado.' }) });
  });
  await page.route('**/Account/ConfirmEmail/', async route => {
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        value: {
          authenticated: true,
          accessToken: 'token-after-confirmation',
          userId: 'user-after-confirmation',
        },
      }),
    });
  });
  await page.goto('/confirmar-email');
  await page.locator('#confirmation-email').fill('raffa+session@example.com');
  await page.locator('.email-confirmation__card button').first().click();
  await page.locator('#confirmation-code').fill('123456');
  await page.getByRole('button', { name: 'Confirmar e continuar' }).click();

  await expect(page).toHaveURL(/\/$/);
  await expect.poll(() => page.evaluate(() => localStorage.getItem('shareBookUser'))).toContain('token-after-confirmation');
});

async function completeAccountStep(page: Page): Promise<void> {
  await page.locator('#name').fill('Raffa Cabo Frio');
  await page.locator('#age').fill('48');
  await page.locator('#email').fill('raffa+e2e@example.com');
  await page.locator('#password').fill('segredo');
  await page.locator('#confirmPassword').fill('segredo');
  await page.locator('#phone').fill('22988317391');
}

async function completeAddressStep(page: Page): Promise<void> {
  await page.locator('#postalCode').fill('01310940');
  await page.locator('#street').fill('Avenida Paulista');
  await page.locator('#number').fill('900');
  await page.locator('#neighborhood').fill('Bela Vista');
  await page.locator('#city').fill('São Paulo');
  await page.locator('#state').fill('SP');
  await page.locator('#country').fill('Brasil');
}
