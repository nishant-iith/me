import { HashnodePost } from '../types';

interface HashnodeEdge {
    node: HashnodePost;
}

// Blog requests go to our own cached Pages Function (/api/blog), which reads the
// publication's public RSS feed and caches it at the edge for 5 minutes.
// The old standalone blog-proxy Worker is no longer called from the client.
const BLOG_PROXY_API = import.meta.env.VITE_BLOG_PROXY_URL ?? '/api/blog';

export const blogApi = {
    getPosts: async (host: string, first: number = 10): Promise<HashnodePost[]> => {
        try {
            const response = await fetch(BLOG_PROXY_API, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    operation: 'GetPosts',
                    variables: { host, first },
                }),
            });

            if (!response.ok) {
                throw new Error(`Blog proxy returned ${response.status}`);
            }

            const data = await response.json();

            if (data.errors) {
                throw new Error(`Blog API Error: ${JSON.stringify(data.errors)}`);
            }

            return data.data?.publication?.posts?.edges?.map((edge: HashnodeEdge) => edge.node) || [];
        } catch (error) {
            // Rethrow so react-query treats this as an error state instead of
            // silently rendering "No posts yet" when the API is down.
            console.error('Failed to fetch posts:', error);
            throw error;
        }
    },

    getPost: async (host: string, slug: string): Promise<HashnodePost | null> => {
        try {
            const response = await fetch(BLOG_PROXY_API, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    operation: 'GetPost',
                    variables: { host, slug },
                }),
            });

            if (!response.ok) {
                throw new Error(`Blog proxy returned ${response.status}`);
            }

            const data = await response.json();

            if (data.errors) {
                throw new Error(`Blog API Error: ${JSON.stringify(data.errors)}`);
            }

            return data.data?.publication?.post || null;
        } catch (error) {
            console.error('Failed to fetch post:', error);
            throw error;
        }
    }
};
