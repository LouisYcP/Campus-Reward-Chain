import loginHero from "../../../assets/login.svg";

type AuthHeroProps = {
  appDisplayName: string;
  isAdminRoute: boolean;
};

export function AuthHero({ appDisplayName, isAdminRoute }: AuthHeroProps) {
  return (
    <div className="hero-panel">
      <div className="hero-copy-block">
        <p className="hero-kicker">{isAdminRoute ? "Admin" : appDisplayName}</p>
        <h1>
          {isAdminRoute ? (
            <>
              Admin
              <br />
              access
            </>
          ) : (
            <>
              광고,
              <br />
              플랫폼에서
              <br />
              해방되다
            </>
          )}
        </h1>
        <p className="hero-copy">
          {isAdminRoute
            ? "허용된 관리자만 운영 현황을 확인할 수 있습니다."
            : "캠퍼스 미션 참여와 광고 보상을 하나의 흐름으로 연결합니다."}
        </p>
      </div>

      <div className="hero-visual">
        <div className="hero-illustration-frame">
          <img src={loginHero} alt="" className="hero-illustration" />
        </div>
      </div>
    </div>
  );
}
