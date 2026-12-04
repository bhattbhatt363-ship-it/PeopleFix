import React from 'react';
import {
  Construction,
  Trash2,
  Droplets,
  Zap,
  Lightbulb,
  Waves,
  Building2,
  CloudFog,
  ShieldAlert,
  PawPrint,
  BookOpen,
  HeartPulse,
  Bus,
  HandHeart,
  Compass,
} from 'lucide-react';

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  Construction,
  Trash2,
  Droplets,
  Zap,
  Lightbulb,
  Waves,
  Building2,
  CloudFog,
  ShieldAlert,
  PawPrint,
  BookOpen,
  HeartPulse,
  Bus,
  HandHeart,
  Compass,
};

export function CategoryIcon({ name, className = 'w-5 h-5' }: { name: string; className?: string }) {
  const IconComp = ICON_MAP[name] || Compass;
  return <IconComp className={className} />;
}
