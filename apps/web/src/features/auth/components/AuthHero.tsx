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
      </div>

      <div className="hero-visual">
        <div className="hero-illustration-frame">
          <img src={loginHero} alt="" className="hero-illustration" />
        </div>
      </div>
    </div>
  );
}
