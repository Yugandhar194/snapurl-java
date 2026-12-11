import LegacyPage from "../../LegacyPage";

export default async function ImageViewerPage({ params }) {
  const { id } = await params;
  return <LegacyPage file="image-viewer.html" />;
}