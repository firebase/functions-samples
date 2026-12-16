/**
 * Copyright 2024 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import {requiresAPI} from "firebase-functions";
import {onCall, CallableRequest} from "firebase-functions/https";
import {defineSecret} from "firebase-functions/params";
import {google, youtube_v3} from "googleapis";

requiresAPI("youtube.googleapis.com", "Needed to query YouTube Data API v3");

const youtubeApiKey = defineSecret("YOUTUBE_API_KEY");

const FIREBASE_YOUTUBE_CHANNEL_ID = "UCP4bf6IHJJQehibu6ai__cg";

export const getChannelInfo = onCall(
  {secrets: [youtubeApiKey]},
  async (request: CallableRequest) => {
    const youtube = google.youtube({
      version: "v3",
      auth: youtubeApiKey.value(),
    });

    const channelId = request.data.channelId || FIREBASE_YOUTUBE_CHANNEL_ID;

    // Fetch channel information
    // https://developers.google.com/youtube/v3/docs/channels/list
    const {data: channelData} = await youtube.channels.list({
      part: ["snippet", "statistics"],
      id: [channelId],
      maxResults: 1,
    });

    if (!channelData.items || channelData.items.length !== 1) {
      return {error: `Channel with ID ${channelId} not found.`};
    }

    const channel = channelData.items[0];

    // Fetch the channel's latest videos
    // https://developers.google.com/youtube/v3/docs/search/list
    const {data: videoData} = await youtube.search.list({
      part: ["id", "snippet"],
      order: "date",
      channelId,
      maxResults: 3,
    });

    const videos = videoData.items || [];

    return {
      id: channelId,
      channelTitle: channel.snippet!.title,
      channelDescription: channel.snippet!.description,
      subscriberCount: channel.statistics!.subscriberCount,
      recentVideos: videos.map((video: youtube_v3.Schema$SearchResult) => {
        return {
          videoTitle: video.snippet!.title,
          videoUrl: `https://www.youtube.com/watch?v=${video.id!.videoId}`,
          videoDescription: video.snippet!.description,
        };
      }),
    };
  },
);
