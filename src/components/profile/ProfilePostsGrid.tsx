import { useState, type ReactNode } from 'react';
import { SquaresFour, BookmarkSimple, Play, Heart, ChatCircle, MusicNote, Ticket } from '@phosphor-icons/react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Skeleton } from '@/components/ui/skeleton';
import { PostDetailDialog } from '@/components/feed/PostDetailDialog';
import { useUserPosts, useTaggedPosts } from '@/hooks/useUserPosts';
import { useUserLikes, useLikePost } from '@/hooks/usePosts';
import type { PostWithAuthor } from '@/hooks/usePosts';
import { isTextOnlyPost } from '@/lib/postMedia';
import { TextPostTile } from '@/components/feed/TextPostTile';

interface ProfilePostsGridProps {
  profileId?: string;
  /** Optional third tab "Deals". */
  deals?: { count: number; content: ReactNode };
  tab?: string;
  onTabChange?: (tab: string) => void;
}

/** Post thumbnail; shows a neutral image placeholder when the file can't be loaded. */
const GridImage = ({ src, alt }: { src: string; alt: string }) => {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <div className="flex items-center justify-center h-full w-full absolute inset-0 bg-muted" data-testid="grid-image-fallback">
        <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 256 256" fill="none" aria-hidden="true">
          <path d="M216 40H40a16 16 0 0 0-16 16v144a16 16 0 0 0 16 16h176a16 16 0 0 0 16-16V56a16 16 0 0 0-16-16ZM40 56h176v94.75l-46.75-46.75a8 8 0 0 0-11.32 0L99.31 162.62 76.69 140a8 8 0 0 0-11.32 0L40 165.38Zm0 144v-15.38l36-36 22.75 22.75a8 8 0 0 0 11.32 0L168 113.25 216 161.25V200Z" fill="hsl(0 0% 40%)" />
          <circle cx="100" cy="108" r="20" fill="hsl(0 0% 40%)" />
        </svg>
      </div>
    );
  }
  return (
    <img src={src} alt={alt} className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-110" loading="lazy" onError={() => setFailed(true)} />
  );
};

export const ProfilePostsGrid = ({ profileId, deals, tab, onTabChange }: ProfilePostsGridProps) => {
  const { data: userPosts, isLoading: postsLoading } = useUserPosts(profileId);
  const { data: taggedPosts, isLoading: taggedLoading } = useTaggedPosts(profileId);
  const { data: likedPosts = [] } = useUserLikes();
  const likeMutation = useLikePost();
  const [selectedPost, setSelectedPost] = useState<PostWithAuthor | null>(null);
  const handleLike = (postId: string, isLiked: boolean) => { likeMutation.mutate({ postId, isLiked }); };

  return (
    <div className="mt-6">
      <Tabs defaultValue="posts" value={tab} onValueChange={onTabChange} className="w-full">
        <TabsList className={`grid w-full ${deals ? 'grid-cols-3' : 'grid-cols-2'} bg-transparent border-b border-border rounded-none p-0 h-auto`}>
          <TabsTrigger value="posts" className="gap-2 rounded-none bg-transparent py-3 text-muted-foreground data-[state=active]:bg-transparent data-[state=active]:text-foreground data-[state=active]:font-bold data-[state=active]:tab-underline-active data-[state=active]:shadow-none">
            <SquaresFour weight="bold" className="h-4 w-4" /><span>Beiträge</span>
          </TabsTrigger>
          <TabsTrigger value="tagged" className="gap-2 rounded-none bg-transparent py-3 text-muted-foreground data-[state=active]:bg-transparent data-[state=active]:text-foreground data-[state=active]:font-bold data-[state=active]:tab-underline-active data-[state=active]:shadow-none">
            <BookmarkSimple weight="bold" className="h-4 w-4" /><span>Markiert</span>
          </TabsTrigger>
          {deals && (
            <TabsTrigger value="deals" data-testid="profile-deals-tab" className="gap-2 rounded-none bg-transparent py-3 text-muted-foreground data-[state=active]:bg-transparent data-[state=active]:text-foreground data-[state=active]:font-bold data-[state=active]:tab-underline-active data-[state=active]:shadow-none">
              <Ticket weight="bold" className="h-4 w-4" /><span>Deals{deals.count ? ` (${deals.count})` : ''}</span>
            </TabsTrigger>
          )}
        </TabsList>
        <TabsContent value="posts" className="mt-4"><PostsGrid posts={userPosts} isLoading={postsLoading} onPostClick={setSelectedPost} emptyMessage="Noch keine Beiträge" /></TabsContent>
        <TabsContent value="tagged" className="mt-4"><PostsGrid posts={taggedPosts} isLoading={taggedLoading} onPostClick={setSelectedPost} emptyMessage="Noch keine Markierungen" /></TabsContent>
        {deals && <TabsContent value="deals" className="mt-4">{deals.content}</TabsContent>}
      </Tabs>
      <PostDetailDialog
        post={selectedPost}
        isLiked={selectedPost ? likedPosts.includes(selectedPost.id) : false}
        onLike={handleLike}
        onClose={() => setSelectedPost(null)}
      />
    </div>
  );
};

const PostsGrid = ({ posts, isLoading, onPostClick, emptyMessage }: { posts?: PostWithAuthor[]; isLoading: boolean; onPostClick: (post: PostWithAuthor) => void; emptyMessage: string }) => {
  if (isLoading) return (<div className="masonry-grid">{[...Array(6)].map((_, i) => <Skeleton key={i} className="aspect-square w-full rounded-xl" />)}</div>);
  if (!posts || posts.length === 0) return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <div className="w-20 h-20 rounded-full glass flex items-center justify-center mb-4"><SquaresFour weight="thin" className="h-10 w-10 text-muted-foreground" /></div>
      <p className="text-muted-foreground">{emptyMessage}</p>
    </div>
  );
  return (
    <div className="masonry-grid">
      {posts.map((post) => {
        const isLive = (post as any).post_type === 'moment_x' || (new Date().getTime() - new Date(post.created_at).getTime()) < 30 * 60 * 1000;
        return (
          <button key={post.id} onClick={() => onPostClick(post)} className="group relative aspect-square overflow-hidden rounded-lg bg-muted focus:outline-none transition-all duration-300 hover:scale-[1.03] hover:z-10">
            {isTextOnlyPost(post) ? (
              <TextPostTile caption={post.caption} />
            ) : post.media_type === 'video' ? (
              <><video src={post.media_url} className="h-full w-full object-cover" muted /><div className="absolute right-2 top-2 glass rounded-full p-1.5"><Play weight="fill" className="h-3 w-3 text-white" /></div></>
            ) : (
              <GridImage src={post.media_url} alt={post.caption || 'Post'} />
            )}
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-black/60 to-transparent" />
            {isLive && <div className="absolute left-2 top-2 flex items-center gap-1 glass-pill rounded-full px-2 py-1"><div className="h-2 w-2 rounded-full bg-destructive live-pulse" /><span className="text-[10px] font-bold text-white">LIVE</span></div>}
            {post.music_url && <div className="absolute bottom-2 left-2 flex items-center gap-1.5 glass rounded-full px-2 py-1"><MusicNote weight="thin" className="h-3 w-3 text-white" /><div className="music-dots"><div className="music-dot" /><div className="music-dot" /><div className="music-dot" /><div className="music-dot" /></div></div>}
            <div className="absolute inset-0 flex items-center justify-center gap-4 bg-black/60 backdrop-blur-sm opacity-0 transition-all duration-300 group-hover:opacity-100">
              <div className="flex items-center gap-1.5 text-white"><Heart weight="fill" className="h-5 w-5" /><span className="font-bold">{post.likes_count}</span></div>
              <div className="flex items-center gap-1.5 text-white"><ChatCircle weight="fill" className="h-5 w-5" /><span className="font-bold">{post.comments_count}</span></div>
            </div>
          </button>
        );
      })}
    </div>
  );
};
