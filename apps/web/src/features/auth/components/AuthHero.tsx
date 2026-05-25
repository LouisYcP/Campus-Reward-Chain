import loginHero from "../../../assets/login.svg";

type AuthHeroProps = {
  appDisplayName: string;
};

export function AuthHero({ appDisplayName }: AuthHeroProps) {
  return (
    <div className="hero-panel">
      <div className="hero-copy-block">
        <p className="hero-kicker">{appDisplayName}</p>
        <h1>
          광고,
          <br />
          플랫폼에서
          <br />
          해방되다
        </h1>
        <p className="hero-copy">캠퍼스 미션 참여와 광고 보상을 하나의 흐름으로 연결합니다.</p>
      </div>

      <div className="hero-visual">
        <div className="hero-illustration-frame">
          <img src={loginHero} alt="" className="hero-illustration" />
        </div>
      </div>
    </div>
  );
}
