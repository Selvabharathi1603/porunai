import PassesExperience, {
  PassesHeroData,
} from "@/components/client/passes/PassesExperience";
import { fetchCmsSection } from "@/lib/cms";

const DEFAULT_HERO: PassesHeroData = {
  eyebrow: "Membership Architecture & Privileges",
  tamilTag: "உறுப்பினர் சலுகைகள்",
  title: "One Club Pass. Every Porunai Privilege.",
  subtitle:
    "Choose an all-inclusive club tier, a dedicated service pass, or build your own bespoke bundle with instant digital QR access.",
};

export default async function PassesPage() {
  const hero = await fetchCmsSection("passes", "hero", DEFAULT_HERO);

  return <PassesExperience hero={hero} />;
}
