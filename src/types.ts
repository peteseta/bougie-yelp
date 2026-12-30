export type Site = {
  website: string;
  author: string;
  profile: string;
  desc: string;
  title: string;
  /** Social preview for pages without their own. Defaults to /og.png. */
  ogImage?: string;
  /** Posts on each page of a tag. */
  postPerPage: number;
  editPost?: {
    url?: URL["href"];
    text?: string;
    appendFilePath?: boolean;
  };
};
