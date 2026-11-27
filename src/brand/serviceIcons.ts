import {
  BriefcaseBusiness,
  HandHeart,
  MessageCircle,
  Stethoscope,
  type LucideIcon,
} from "lucide-react";

// Line icons for the service blocks, shared by the booking form and "Kohtumised".
const serviceIcons: Record<string, LucideIcon> = {
  "social-rehabilitation": HandHeart,
  "work-rehabilitation": BriefcaseBusiness,
  "paid-services": MessageCircle,
  "health-services": Stethoscope,
};

export const serviceIcon = (id: string): LucideIcon =>
  serviceIcons[id] ?? HandHeart;
