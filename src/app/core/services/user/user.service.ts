import { Injectable, Inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, Subject } from 'rxjs';
import { map } from 'rxjs/operators';
import { User } from '../../models/user';
import { UserInfo } from '../../models/userInfo';
import { ChangePasswordUserVM } from '../../models/ChangePasswordUserVM';
import { AnonymizeUserVM } from '../../models/AnonymizeUserVM';
import { ChangeUserPasswordByHashCodeVM } from '../../models/ChangeUserPasswordByHashCodeVM';
import { ForgotMyPasswordVM } from '../../models/forgotMyPasswordVM';
import { Profile } from '../../models/profile';
import { BrowserStorageService } from '../platform/browser-storage.service';

import { APP_CONFIG, AppConfig } from '../../../app-config.module';

@Injectable()
export class UserService {
  private _subject = new Subject<any>();

  constructor(
    private _http: HttpClient,
    @Inject(APP_CONFIG) private config: AppConfig,
    private _browserStorage: BrowserStorageService
  ) {}

  getAll() {
    return this._http.get<User[]>(`${this.config.apiEndpoint}/users`);
  }

  getUserData() {
    return this._http.get<UserInfo>(`${this.config.apiEndpoint}/Account`);
  }

  register(user: User) {
    return this._http.post<any>(`${this.config.apiEndpoint}/Account/Register`, user).pipe(
      map((response) => {
        if (response.authenticated) {
          this.persistAuthenticatedUser(response);
        }
        return response;
      })
    );
  }

  update(userInfo: UserInfo) {
    return this._http.put<any>(`${this.config.apiEndpoint}/Account`, userInfo);
  }

  changePassword(changePasswordUserVM: ChangePasswordUserVM) {
    return this._http.put<any>(`${this.config.apiEndpoint}/Account/ChangePassword/`, changePasswordUserVM);
  }

  resetPassword(forgotMyPasswordVM: ForgotMyPasswordVM) {
    return this._http.post<any>(`${this.config.apiEndpoint}/Account/ForgotMyPassword/`, forgotMyPasswordVM);
  }

  changeUserPasswordByHashCode(changeUserPasswordByHashCodeVM: ChangeUserPasswordByHashCodeVM) {
    return this._http.put<any>(
      `${this.config.apiEndpoint}/Account/ChangeUserPasswordByHashCode/`,
      changeUserPasswordByHashCodeVM
    );
  }

  parentAproval(hashCode: string) {
    return this._http.put<any>(`${this.config.apiEndpoint}/Account/ParentAproval/`, {
      ParentHashCodeAproval: hashCode,
    });
  }

  confirmEmail(email: string, code: string) {
    return this._http.put<any>(`${this.config.apiEndpoint}/Account/ConfirmEmail/`, { email, code }).pipe(
      map((response) => {
        if (response?.value?.authenticated) {
          this.persistAuthenticatedUser(response.value);
        }
        return response;
      })
    );
  }

  confirmEmailLink(token: string) {
    return this._http.put<any>(`${this.config.apiEndpoint}/Account/ConfirmEmailLink/`, { token }).pipe(
      map((response) => {
        if (response?.value?.authenticated) {
          this.persistAuthenticatedUser(response.value);
        }
        return response;
      })
    );
  }

  sendEmailConfirmationCode(email: string) {
    return this._http.post<any>(`${this.config.apiEndpoint}/Account/ResendEmailConfirmation`, { email });
  }

  delete(id: number) {
    // return this._http.delete(`${this.config.apiEndpoint}/users/` + id);
  }

  setLoggedUser(user: User | null) {
    this._subject.next(user);
  }

  private persistAuthenticatedUser(user: any): void {
    this._browserStorage.setItem('shareBookUser', JSON.stringify(user));
    this.setLoggedUser(user);
  }

  getLoggedUser(): Observable<any> {
    return this._subject.asObservable();
  }

  getLoggedUserFromLocalStorage() {
    const userJson = this._browserStorage.getItem('shareBookUser');
    if (userJson) {
      return JSON.parse(userJson);
    }
    return;
  }

  getProfile() {
    return this._http.get<Profile>(`${this.config.apiEndpoint}/account/profile`);
  }

  downloadData() {
    return this._http.get<UserInfo>(`${this.config.apiEndpoint}/Account`);
  }

  whoAccessed() {
    const userJson = this._browserStorage.getItem('shareBookUser');
    const userId = userJson ? JSON.parse(userJson).userId : '';
    return this._http.get<any>(
      `${this.config.apiEndpoint}/Account/WhoAccessed/${userId}`
    );
  }

  anonymize(dto: AnonymizeUserVM) {
    return this._http.post<any>(`${this.config.apiEndpoint}/Account/Anonymize`, dto);
  }

  unsubscribe(userId: string, token: string) {
    return this._http.post<{ success: boolean }>(`${this.config.apiEndpoint}/Account/Unsubscribe`, {
      userId,
      token,
    });
  }
}
