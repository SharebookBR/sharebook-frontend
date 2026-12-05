import { Component, OnInit, OnDestroy, ChangeDetectionStrategy } from '@angular/core';
import { UntypedFormBuilder, UntypedFormGroup, Validators, UntypedFormControl } from '@angular/forms';
import { of, Subject } from 'rxjs';
import { catchError, takeUntil } from 'rxjs/operators';

import * as AppConst from 'src/app/core/utils/app.const';
import { ContactUsService } from 'src/app/features/contact/services/contact-us.service';
import { ToastrService } from 'ngx-toastr';
import { SeoService } from 'src/app/core/services/seo/seo.service';
import { ActivatedRoute } from '@angular/router';
import { UserService } from 'src/app/core/services/user/user.service';

@Component({
    selector: 'app-contact-us',
    templateUrl: './contact-us.component.html',
    styleUrls: ['./contact-us.component.css'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class ContactUsComponent implements OnInit, OnDestroy {
  formGroup: UntypedFormGroup;
  isSent: Boolean;
  isLoading: Boolean = false;
  pageTitle: string;

  private _destroySubscribes$ = new Subject<void>();

  constructor(
    private _formBuilder: UntypedFormBuilder,
    private _scContactUs: ContactUsService,
    private _toastr: ToastrService,
    private _seo: SeoService,
    private _route: ActivatedRoute,
    private _scUser: UserService
  ) {
    this.createFormGroup();
  }

  ngOnInit() {
    const message = this._route.snapshot.queryParamMap.get('message');
    if (message) {
      this.formGroup.patchValue({ message });
    }
    this.fillLoggedUserData();
    this._seo.generateTags({
      title: 'Fale Conosco',
      description:
        'Tem alguma dúvida, sugestão de melhoria ou crítica? Entre em contato conosco.' +
        ' É sempre um prazer atendê-lo.Também estamos buscando apoiadores e parceiros pro projeto. ' +
        'Se você conhece alguém, não hesite em entrar em contato. Obrigado.',
      slug: 'fale-conosco'
    });
  }

  private fillLoggedUserData() {
    if (!this._scUser.getLoggedUserFromLocalStorage()) {
      return;
    }

    this._scUser.getUserData()
      .pipe(
        takeUntil(this._destroySubscribes$),
        catchError(() => of(null))
      )
      .subscribe(userInfo => {
        if (!userInfo) {
          return;
        }

        this.formGroup.patchValue({
          name: userInfo.name || '',
          email: userInfo.email || '',
          phone: userInfo.phone || ''
        });
      });
  }

  createFormGroup() {
    this.formGroup = this._formBuilder.group({
      id: '',
      name: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(200)]],
      email: ['', [Validators.required, Validators.pattern(AppConst.emailPattern)]],
      phone: ['', [Validators.pattern(AppConst.phonePattern)]],
      message: ['', [Validators.required, Validators.minLength(20), Validators.maxLength(512)]],
      recaptchaReactive: new UntypedFormControl(null, Validators.required)
    });
  }

  onContactUs() {
    if (this.formGroup.valid) {
      this.isLoading = true;
      if (!this.formGroup.value.id) {
        this._scContactUs.contactUs(this.formGroup.value)
        .pipe(
          takeUntil(this._destroySubscribes$)
        )
        .subscribe(resp => {
          if (resp.success) {
            this.isSent = true;
            this._toastr.success('Mensagem enviada com sucesso!');
            this.pageTitle = 'Obrigado por entrar em contato! ^^ ';
          } else {
            this._toastr.error(resp.messages[0]);
          }
          this.isLoading = false;
        });
      }
    }
  }

  ngOnDestroy() {
    this._destroySubscribes$.next();
    this._destroySubscribes$.complete();
  }
}
