import mariaLogo from "@/assets/maria-logo.png";

interface Props {
  state?: "idle" | "thinking" | "speaking";
  size?: "sm" | "md" | "lg";
}

const SIZES = {
  sm: "w-12 h-12",
  md: "w-20 h-20",
  lg: "w-44 h-44 sm:w-56 sm:h-56",
};

export const MariaAvatar = ({ size = "md" }: Props) => {
  const dim = SIZES[size];

  return (
    <div className={`relative ${dim} flex items-center justify-center`}>
      <img
        src={mariaLogo}
        alt="MarIA"
        className="w-full h-full object-cover rounded-full"
      />
    </div>
  );
};
