import { profileAvatarPresets, type ProfileAvatarPreset } from "../lib/cloudApi";

export default function ProfileAvatar({ name, preset, imageUrl, className = "" }: {
  name: string;
  preset: ProfileAvatarPreset;
  imageUrl: string | null;
  className?: string;
}) {
  return (
    <span className={`profile-avatar profile-avatar--${preset}${className ? ` ${className}` : ""}`} role="img" aria-label={`${name}'s profile picture`}>
      {imageUrl ? <img src={imageUrl} alt="" /> : <span aria-hidden="true">{profileAvatarPresets[preset]}</span>}
    </span>
  );
}
