import { BookToAdminProfile } from 'src/app/features/book/BookToAdminProfile';
import { Profile } from 'src/app/core/models/profile';
import { FreightIncentiveDialogComponent } from './../freight-incentive-dialog/freight-incentive-dialog.component';
import { CropImageDialogComponent } from '../crop-image-dialog/crop-image-dialog.component';
import { Component, OnInit, OnDestroy, ChangeDetectionStrategy } from '@angular/core';
import { AbstractControl, UntypedFormBuilder, UntypedFormControl, UntypedFormGroup, Validators } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { Subject, BehaviorSubject, of } from 'rxjs';
import { takeUntil, catchError } from 'rxjs/operators';

import { MatDialog } from '@angular/material/dialog';
import { Options, ImageResult } from 'ngx-image2dataurl';

import { BookService } from 'src/app/features/book/services/book.service';
import { CategoryService } from 'src/app/features/category/services/category.service';
import { Category } from 'src/app/features/category/category';
import { FreightOptions } from 'src/app/features/book/freightOptions';
import { User } from 'src/app/core/models/user';
import { UserService } from 'src/app/core/services/user/user.service';
import { ToastrService } from 'ngx-toastr';
import { SeoService } from 'src/app/core/services/seo/seo.service';
import { BookType } from 'src/app/features/book/book';

@Component({
    selector: 'app-form',
    templateUrl: './form.component.html',
    styleUrls: ['./form.component.css'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class FormComponent implements OnInit, OnDestroy {
  private getRequiredControl(name: string): AbstractControl {
    const control = this.formGroup.get(name);
    if (!control) {
      throw new Error(`Form control "${name}" not found — createFormGroup() should have created it.`);
    }
    return control;
  }

  formGroup: UntypedFormGroup;
  categorySearchControl = new UntypedFormControl('');
  freightOptions: FreightOptions[] = [];
  categories: Category[] = [];
  filteredCategories: Category[] = [];
  isSaved: Boolean;

  userProfile: Profile;
  buttonSaveLabel: string;
  pageTitle: string;
  isLoading: Boolean = false;
  isLoadingMessage: string;
  itsEditMode: Boolean = false;
  isImageLoaded: Boolean = false;
  isPdfLoaded: Boolean = false;
  requiresCaptchaForCreation = false;
  emailConfirmationRequired = false;
  isResendingEmailConfirmation = false;
  emailConfirmationMessage = '';

  src: string;
  pdfFileName: string = '';
  uploadProgress: number = 0;

  bookTypeOptions = [
    { value: 'Printed', text: 'Livro físico' },
    { value: 'Eletronic', text: 'Livro digital (PDF)' }
  ];
  selectedBookType: BookType = 'Printed';

  shareBookUser = new User();

  private _destroySubscribes$ = new Subject<void>();

  options: Options = {
    resize: {
      maxHeight: 10000,
      maxWidth: 600
    },
    allowedExtensions: ['jpg', 'jpeg', 'png']
  };

  public freightStartSubject = new BehaviorSubject<string>('');
  public freightStart$ = this.freightStartSubject.asObservable();

  constructor(
    private _scBook: BookService,
    private _scCategory: CategoryService,
    private _scUser: UserService,
    private _formBuilder: UntypedFormBuilder,
    private _activatedRoute: ActivatedRoute,
    private _toastr: ToastrService,
    private _seo: SeoService,
    public dialog: MatDialog
  ) {
    /*  Inicializa o formGroup defatult por que é obrigatório  */
    this.createFormGroup();
    this.userProfile = new Profile('');
  }

  ngOnInit() {
    this._seo.generateTags({
      title: 'Doe um livro.',
      description:
        'Doe um livro e você vai ficar emocionado com a experiência. Nossos usuários tem relatado que eh emocionante. ' +
        'Apesar de ser no anonimato você se envolve com muitas histórias incríveis. ' +
        'Vc não faz ideia de como tem pessoas que realmente precisam. ' +
        'E da força transformadora que um simples livro causa na vida de uma pessoa. ' +
        'E que, ao escolher quem vai receber, você passa a fazer parte dessa história.',
      slug: 'doar-livro',
    });

    this.findProfile();

    if (this._scUser.getLoggedUserFromLocalStorage()) {
      this.shareBookUser = this._scUser.getLoggedUserFromLocalStorage();
    }

    this._scBook
      .getFreightOptions()
      .pipe(
        takeUntil(this._destroySubscribes$),
        catchError(() => of([] as FreightOptions[]))
      )
      .subscribe((data) => (this.freightOptions = data));

    this._scCategory
      .getAll()
      .pipe(
        takeUntil(this._destroySubscribes$),
        catchError(() => of([] as Category[]))
      )
      .subscribe((data) => {
        this.categories = this._scCategory.flattenForSelect(data);
        this.filteredCategories = this.categories;
        this.syncCategorySearchControl();
      });

    this.categorySearchControl.valueChanges
      .pipe(takeUntil(this._destroySubscribes$))
      .subscribe((value) => {
        const searchTerm = this.getCategorySearchTerm(value);
        this.filteredCategories = this.filterCategories(searchTerm);

        const selectedCategory = this.findSelectedCategory();
        const selectedLabel = selectedCategory ? this.getCategoryOptionLabel(selectedCategory) : '';

        if (typeof value === 'string' && value !== selectedLabel) {
          this.getRequiredControl('categoryId').setValue('');
        }
      });
  }

  createFormGroup() {
    this.formGroup = this._formBuilder.group({
      bookId: '',
      title: [
        '',
        [
          Validators.required,
          Validators.minLength(3),
          Validators.maxLength(200),
        ],
      ],
      author: [
        '',
        [
          Validators.required,
          Validators.minLength(3),
          Validators.maxLength(200),
        ],
      ],
      categoryId: ['', [Validators.required]],
      userId: ['', [Validators.required]],
      freightOption: [null],
      chooseDate: [null],
      imageBytes: [''],
      imageName: [''],
      imageUrl: '',
      imageSlug: '',
      synopsis: ['', [Validators.maxLength(2000)]],
      maxRequestsOverride: [null, [Validators.min(1), Validators.pattern(/^\d+$/)]],
      agreeToTerms: [false],
      type: ['Printed'],
      pdfBytes: [null],
      agreeToAntiPiracy: [false],
      recaptchaReactive: [''],
    });

    this.updateValidators();
  }

  updateValidators() {
    const freightControl = this.getRequiredControl('freightOption');
    const pdfControl = this.getRequiredControl('pdfBytes');
    const antiPiracyControl = this.getRequiredControl('agreeToAntiPiracy');
    const agreeToTermsControl = this.getRequiredControl('agreeToTerms');

    if (this.selectedBookType === 'Printed') {
      freightControl.setValidators([Validators.required]);
      agreeToTermsControl.setValidators([Validators.requiredTrue]);
      pdfControl.clearValidators();
      antiPiracyControl.clearValidators();
    } else {
      freightControl.clearValidators();
      agreeToTermsControl.clearValidators();
      if (!this.isPdfLoaded) {
        pdfControl.setValidators([Validators.required]);
      } else {
        pdfControl.clearValidators();
      }
      antiPiracyControl.setValidators([Validators.requiredTrue]);
    }

    freightControl.updateValueAndValidity();
    pdfControl.updateValueAndValidity();
    antiPiracyControl.updateValueAndValidity();
    agreeToTermsControl.updateValueAndValidity();
  }

  findProfile() {
    this._scUser
      .getProfile()
      .pipe(
        takeUntil(this._destroySubscribes$),
        catchError(() => of<Profile | null>(null))
      )
      .subscribe(profile => {
        if (!profile) {
          this._toastr.error('Não foi possível carregar seu perfil agora.');
          return;
        }
        this.userProfile = profile;
        this.createFormGroup();
        this.getBookSaved();
        this.buildFormsLabels();
        this.loadCaptchaRequirement();
      });
  }

  buildFormsLabels() {
    if (this.userProfile.profile === 'User' || !this.itsEditMode) {
      this.buttonSaveLabel = 'Doar este livro';
      this.pageTitle = 'Quero doar um livro';
    } else {
      this.buttonSaveLabel = 'Salvar';
      this.pageTitle = 'Editar livro';
    }
  }

  getBookSaved() {
    let bookId = '';
    this._activatedRoute.params
      .pipe(takeUntil(this._destroySubscribes$))
      .subscribe((param) => (bookId = param.id));
    this.itsEditMode = !!bookId;
    if (this.userProfile.profile === 'Administrator' && bookId) {
      this._scBook
        .getById(bookId)
        .pipe(
          takeUntil(this._destroySubscribes$),
          catchError(() => of<BookToAdminProfile | null>(null))
        )
        .subscribe((book) => {
          if (!book) {
            this._toastr.error('Não foi possível carregar os dados do livro agora.');
            return;
          }
          const bookForUpdate = {
            bookId: book.id,
            title: book.title,
            author: book.author,
            categoryId: book.categoryId,
            userId: book.userId,
            freightOption: book.freightOption,
            chooseDate: book.chooseDate ? this.formatDateForInput(book.chooseDate) : null,
            imageBytes: '',
            imageName: null,
            imageUrl: book.imageUrl,
            imageSlug: book.imageSlug,
            synopsis: !!book.synopsis ? book.synopsis : '',
            maxRequestsOverride: book.maxRequestsOverride ?? null,
            agreeToTerms: true,
            type: book.type || 'Printed',
            pdfBytes: null,
            agreeToAntiPiracy: true,
            recaptchaReactive: '',
          };

          const isEbook = book.type === 'Eletronic' || !!book.eBookPdfPath;
          this.selectedBookType = isEbook ? 'Eletronic' : 'Printed';

          if (book.eBookPdfPath) {
            this.isPdfLoaded = true;
            this.pdfFileName = book.eBookPdfPath;
          }

          this.updateValidators();

          this.formGroup.controls['freightOption'].setValue(book.freightOption);
          const freightOption = this.freightOptions.find(frete => frete.value === book.freightOption);
          if (freightOption) {
            this.freightStartSubject.next(freightOption.text);
          }
          this.formGroup.setValue(bookForUpdate);
          this.syncCategorySearchControl();
        });
    }

    // ao doar um livro, o userId é do usuário logado.
    if (!this.itsEditMode) {
      this.getRequiredControl('userId').setValue(this.shareBookUser['userId']);
    }
  }

  onAddBook() {
    if (!this.formGroup.valid) {
      return false;
    }

    if (this.userProfile.profile === 'User' && !this.isImageLoaded) {
      this._toastr.error('Selecionar imagem da capa do livro.');
      return false;
    }

    if (this.selectedBookType === 'Eletronic' && !this.isPdfLoaded) {
      this._toastr.error('Selecione o arquivo PDF do livro digital.');
      return false;
    }

    this.isLoading = true;
    this.uploadProgress = 0;
    this.isLoadingMessage = 'Aguarde...';

    if (!this.formGroup.value.bookId) {
      if (!this.formGroup.value.imageName) {
        this.formGroup.value.imageName = 'iPhone-image.jpg'; // Para iphone o mesmo não envia o nome da imagem
      }

      const bookData = this.prepareBookPayload();

      if (this.selectedBookType === 'Eletronic') {
        this._scBook
          .createWithProgress(bookData, (progress) => {
            this.uploadProgress = progress;
            this.isLoadingMessage = progress < 100 ? `Enviando PDF... ${progress}%` : 'Processando...';
          })
          .pipe(takeUntil(this._destroySubscribes$))
          .subscribe({
            next: (resp) => {
              if (resp.success) {
                this.isSaved = true;
                this._toastr.success('Livro digital cadastrado com sucesso!');
                this.pageTitle = 'Obrigado por ajudar.';
              } else {
                this._toastr.error(resp.messages[0]);
              }
              this.isLoading = false;
              this.uploadProgress = 0;
            },
            error: (err) => {
              this.handleCreationError(err, 'Erro ao enviar o livro digital. Tente novamente.');
              this.resetRecaptcha();
              this.isLoading = false;
              this.uploadProgress = 0;
            }
          });
      } else {
        this._scBook
          .create(bookData)
          .pipe(
            takeUntil(this._destroySubscribes$),
            catchError((error) => {
              this.handleCreationError(error, 'Erro ao cadastrar o livro. Tente novamente.');
              this.resetRecaptcha();
              this.isLoading = false;
              return of(null);
            })
          )
          .subscribe((resp) => {
            if (!resp) {
              return;
            }
            if (resp.success) {
              this.isSaved = true;
              this._toastr.success('Livro cadastrado com sucesso!');
              this.pageTitle = 'Obrigado por ajudar.';
            } else {
              this._toastr.error(resp.messages[0]);
            }
            this.isLoading = false;
          });
      }
    } else {
      const book = this.prepareBookPayload();
      book.id = this.formGroup.value.bookId;
      if (book.imageBytes && !book.imageName) {
        book.imageName = 'capa-atualizada.jpg';
      }
      this._scBook
        .update(book)
        .pipe(takeUntil(this._destroySubscribes$))
        .subscribe(
          (resp) => {
            if (resp['success']) {
              this.happyEnd();
            } else {
              const errorMessages = resp['messages']?.join(' ') || 'Erro inesperado.';
              this._toastr.error(errorMessages);
              this.isLoading = false;
            }
          },
          (error) => {
            console.error('Erro detalhado:', error);
            const errorMessage = error?.error?.messages?.join(' ') || error?.message || 'Erro inesperado.';
            this._toastr.error(errorMessage);
            this.isLoading = false;
          }
        );
    }
  }

  resendEmailConfirmation() {
    const email = this._scUser.getLoggedUserFromLocalStorage()?.email;
    if (!email) {
      this._toastr.info('Informe seu e-mail na tela de confirmação para enviar outro link.');
      return;
    }

    this.isResendingEmailConfirmation = true;
    this._scUser
      .resendEmailConfirmation(email)
      .pipe(takeUntil(this._destroySubscribes$))
      .subscribe({
        next: (response) => {
          this.emailConfirmationMessage = response?.successMessage || 'Enviamos um novo link para o seu e-mail.';
          this._toastr.success(this.emailConfirmationMessage);
          this.isResendingEmailConfirmation = false;
        },
        error: () => {
          this._toastr.error('Não foi possível enviar um novo link agora. Tente novamente em alguns minutos.');
          this.isResendingEmailConfirmation = false;
        }
      });
  }

  private handleCreationError(error: unknown, fallback: string) {
    const message = this.getApiErrorMessage(error, fallback);
    this.emailConfirmationRequired = message === 'Confirme seu e-mail antes de cadastrar um livro.';
    this.emailConfirmationMessage = this.emailConfirmationRequired ? message : '';
    this._toastr.error(message);
  }

  private getApiErrorMessage(error: any, fallback: string): string {
    if (Array.isArray(error)) {
      return error.join(' ') || fallback;
    }

    if (Array.isArray(error?.error?.messages)) {
      return error.error.messages.join(' ') || fallback;
    }

    if (Array.isArray(error?.messages)) {
      return error.messages.join(' ') || fallback;
    }

    return error?.message || fallback;
  }

  openCropDialog() {
    const hasBytes = !!this.formGroup.value.imageBytes;
    const dialogRef = this.dialog.open(CropImageDialogComponent, {
      data: {
        imageUrl: !hasBytes ? this.formGroup.value.imageUrl : undefined,
        imageBase64: hasBytes ? 'data:image/jpeg;base64,' + this.formGroup.value.imageBytes : undefined,
      },
      width: 'min(96vw, 900px)',
      maxWidth: '96vw',
      maxHeight: '92vh',
      autoFocus: false,
      panelClass: 'sharebook-crop-dialog'
    });

    dialogRef.afterClosed().subscribe((croppedBase64: string) => {
      if (croppedBase64) {
        const base64Data = croppedBase64.split(',')[1];
        this.formGroup.controls['imageBytes'].setValue(base64Data);
        this.formGroup.controls['imageName'].setValue('capa-crop.jpg');
        this.isImageLoaded = true;
      }
    });
  }

  onChangeFieldFreightOption(freightOption: string) {
    this.formGroup.controls['freightOption'].setValue(freightOption);

    if (freightOption === 'WithoutFreight') {
      this.dialog.open(FreightIncentiveDialogComponent, {
        width: 'min(92vw, 420px)',
        maxWidth: '92vw',
        autoFocus: false,
        panelClass: 'sharebook-mobile-dialog'
      });
    }
  }

  prepareBookPayload(): any {
    const formValue = { ...this.formGroup.value };

    delete formValue.bookId;
    delete formValue.imageUrl;
    delete formValue.imageSlug;
    delete formValue.agreeToTerms;
    delete formValue.agreeToAntiPiracy;

    if (!this.requiresCaptchaForCreation) {
      delete formValue.recaptchaReactive;
    }

    if (!(this.userProfile.profile === 'Administrator' && this.itsEditMode && this.selectedBookType === 'Printed')) {
      delete formValue.maxRequestsOverride;
    }

    if (this.selectedBookType === 'Printed') {
      delete formValue.pdfBytes;
    } else {
      delete formValue.freightOption;
      formValue.chooseDate = null;
    }

    return formValue;
  }

  restoreDefaultRequestLimit() {
    this.formGroup.controls['maxRequestsOverride'].setValue(null);
  }

  onChangeBookType(bookType: BookType) {
    this.selectedBookType = bookType;
    this.formGroup.controls['type'].setValue(bookType);
    this.updateValidators();

    if (bookType === 'Printed') {
      this.formGroup.controls['pdfBytes'].setValue(null);
      this.isPdfLoaded = false;
      this.pdfFileName = '';
    } else {
      this.formGroup.controls['freightOption'].setValue(null);
    }
  }

  onPdfSelected(event: any) {
    const file = event.target.files[0];
    if (file) {
      if (!file.name.toLowerCase().endsWith('.pdf')) {
        this._toastr.error('Apenas arquivos PDF são permitidos.');
        return;
      }

      if (file.size > 50 * 1024 * 1024) {
        this._toastr.error('O arquivo PDF deve ter no máximo 50MB.');
        return;
      }

      this.isLoading = true;
      this.isLoadingMessage = 'Processando PDF...';

      const reader = new FileReader();
      reader.onload = () => {
        const base64 = (reader.result as string).split(',')[1];
        this.formGroup.controls['pdfBytes'].setValue(base64);
        this.isPdfLoaded = true;
        this.pdfFileName = file.name;
        this.isLoading = false;
      };
      reader.onerror = () => {
        this._toastr.error('Erro ao processar o arquivo PDF.');
        this.isLoading = false;
      };
      reader.readAsDataURL(file);
    }
  }

  onConvertImageToBase64(imageResult: ImageResult) {
    if (!imageResult.error) {
      this.isLoading = true;
      this.isLoadingMessage = 'Processando imagem...';
      this.isImageLoaded = true;
      this.src = imageResult.resized?.dataURL ?? imageResult.dataURL ?? '';
      const img = this.src.split(',');
      this.formGroup.controls['imageBytes'].setValue(img[1]);
      this.isLoading = false;
    } else {
      this.formGroup.controls['imageName'].setErrors({
        InvalidExtension: true,
      });
      this.formGroup.controls['imageBytes'].setValue('');
      this.isImageLoaded = false;
    }
  }

  ngOnDestroy() {
    this._destroySubscribes$.next();
    this._destroySubscribes$.complete();
  }

  private loadCaptchaRequirement() {
    if (this.itsEditMode || this.userProfile.profile === 'Administrator') {
      return;
    }

    this._scBook.requiresCaptchaForCreation()
      .pipe(
        takeUntil(this._destroySubscribes$),
        catchError(() => of({ required: false }))
      )
      .subscribe(({ required }) => {
        this.requiresCaptchaForCreation = required;
        const control = this.getRequiredControl('recaptchaReactive');
        control.setValidators(required ? [Validators.required] : []);
        control.updateValueAndValidity();
      });
  }

  private resetRecaptcha() {
    if (this.requiresCaptchaForCreation) {
      this.getRequiredControl('recaptchaReactive').setValue(null);
    }
  }

  private formatDateForInput(date: Date | string): string | null {
    const parsedDate = new Date(date);
    if (Number.isNaN(parsedDate.getTime())) {
      return null;
    }

    return parsedDate.toISOString().slice(0, 10);
  }

  happyEnd() {
    this.isSaved = true;
    this.pageTitle = 'Registro atualizado';
    this.isLoading = false;
  }

  getCategoryOptionLabel(category: Category): string {
    if (category.parentCategoryId) {
      return `└ ${category.name}`;
    }

    return category.displayName || category.name;
  }

  isCategorySelectable(category: Category): boolean {
    return !category.children || category.children.length === 0;
  }

  getCategoryOptionStyles(category: Category): { [key: string]: string } | null {
    if (!this.isCategorySelectable(category)) {
      return {
        'background-color': '#e2e6ea',
        color: '#5a6268',
        'font-weight': '600'
      };
    }

    return null;
  }

  displayCategoryLabel = (value?: Category | string | null): string => {
    if (!value) {
      return '';
    }

    if (typeof value === 'string') {
      return value;
    }

    return value.displayName || value.name;
  };

  onCategorySelected(category: Category) {
    if (!this.isCategorySelectable(category)) {
      return;
    }

    this.getRequiredControl('categoryId').setValue(category.id);
    this.getRequiredControl('categoryId').markAsTouched();
    this.categorySearchControl.setValue(category, { emitEvent: false });
  }

  onCategoryBlur() {
    this.getRequiredControl('categoryId').markAsTouched();
    this.syncCategorySearchControl();
  }

  private syncCategorySearchControl() {
    const selectedCategory = this.findSelectedCategory();

    if (selectedCategory) {
      this.categorySearchControl.setValue(selectedCategory, { emitEvent: false });
      return;
    }

    this.categorySearchControl.setValue('', { emitEvent: false });
  }

  private findSelectedCategory(): Category | undefined {
    const selectedCategoryId = this.getRequiredControl('categoryId').value;
    return this.categories.find(category => category.id === selectedCategoryId);
  }

  private filterCategories(searchTerm: string): Category[] {
    const normalizedSearch = this.normalizeSearchText(searchTerm);

    if (!normalizedSearch) {
      return this.categories;
    }

    return this.categories.filter(category =>
      this.normalizeSearchText(this.getCategoryFilterText(category)).includes(normalizedSearch)
    );
  }

  private getCategorySearchTerm(value: Category | string | null): string {
    if (!value) {
      return '';
    }

    if (typeof value === 'string') {
      return value;
    }

    return this.getCategoryFilterText(value);
  }

  private getCategoryFilterText(category: Category): string {
    return [category.parentCategoryName, category.name, category.displayName]
      .filter(Boolean)
      .join(' ');
  }

  private normalizeSearchText(value: string): string {
    return (value || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim();
  }
}
