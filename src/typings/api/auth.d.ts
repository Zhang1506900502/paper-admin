declare namespace Api {
  /**
   * namespace Auth
   *
   * backend api module: "auth"
   */
  namespace Auth {
    interface LoginToken {
      access_token: string;
      refresh_token: string;
      expires: number;
    }

    interface UserInfo {
      userId: string;
      userName: string;
      roles: string[];
      buttons: string[];
      nickname: string;
      avatar: string;
      email: string;
      phone: string;
    }

    interface AdminUserInfoResponse {
      user_id: string;
      username: string;
      nickname: string;
      avatar: string;
      email: string;
      phone: string;
      role_code: string;
      roles: string[];
      buttons: string[];
    }
  }
}
