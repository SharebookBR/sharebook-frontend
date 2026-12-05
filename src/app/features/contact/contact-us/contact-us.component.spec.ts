import { UntypedFormBuilder } from '@angular/forms';
import { of, throwError } from 'rxjs';

import { ContactUsComponent } from './contact-us.component';

describe('ContactUsComponent', () => {
  function createComponent(loggedUser: any, userInfo: any = of(null), message: string | null = null) {
    const userService = {
      getLoggedUserFromLocalStorage: jasmine.createSpy('getLoggedUserFromLocalStorage').and.returnValue(loggedUser),
      getUserData: jasmine.createSpy('getUserData').and.returnValue(userInfo),
    };
    const seo = { generateTags: jasmine.createSpy('generateTags') };
    const component = new ContactUsComponent(
      new UntypedFormBuilder(),
      { contactUs: jasmine.createSpy('contactUs') } as any,
      { success: jasmine.createSpy('success'), error: jasmine.createSpy('error') } as any,
      seo as any,
      { snapshot: { queryParamMap: { get: () => message } } } as any,
      userService as any
    );

    return { component, userService, seo };
  }

  it('preenche nome, e-mail e telefone da conta logada', () => {
    const { component, userService } = createComponent(
      { authenticated: true },
      of({ name: 'Maria Silva', email: 'maria@example.com', phone: '(22) 99999-9999' })
    );

    component.ngOnInit();

    expect(userService.getUserData).toHaveBeenCalled();
    expect(component.formGroup.value).toEqual(jasmine.objectContaining({
      name: 'Maria Silva',
      email: 'maria@example.com',
      phone: '(22) 99999-9999',
    }));
  });

  it('mantém a mensagem contextualizada e não chama a conta para visitante', () => {
    const { component, userService } = createComponent(null, of(null), 'Preciso de ajuda com esta entrega.');

    component.ngOnInit();

    expect(userService.getUserData).not.toHaveBeenCalled();
    expect(component.formGroup.controls['message'].value).toBe('Preciso de ajuda com esta entrega.');
  });

  it('mantém o formulário disponível se os dados da conta não carregarem', () => {
    const { component } = createComponent({ authenticated: true }, throwError(() => new Error('offline')));

    component.ngOnInit();

    expect(component.formGroup.controls['name'].value).toBe('');
    expect(component.formGroup.controls['email'].value).toBe('');
    expect(component.formGroup.controls['phone'].value).toBe('');
  });
});
