DROP POLICY IF EXISTS "Avatars publicly readable" ON storage.objects;
CREATE POLICY "Users read own avatars" ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'avatars' AND (storage.foldername(name))[1] = (select auth.uid())::text);