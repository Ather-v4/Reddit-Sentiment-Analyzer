const express = require('express');
const snoowrap = require('snoowrap');
const Sentiment = require('sentiment');
const dotenv = require('dotenv');
dotenv.config();

const app = express();
const sentiment = new Sentiment();

// Initialize snoowrap with Reddit API credentials
const redditClient = new snoowrap({
  userAgent: process.env.REDDIT_USER_AGENT,
  clientId: process.env.REDDIT_CLIENT_ID,
  clientSecret: process.env.REDDIT_CLIENT_SECRET,
  username: process.env.REDDIT_USERNAME,
  password: process.env.REDDIT_PASSWORD,
});

app.set('view engine', 'ejs');
app.use(express.urlencoded({ extended: true }));

// Fetch subreddit details with error handling for not found subreddit
async function getSubredditDetails(subreddit) {
  try {
    const subredditData = await redditClient.getSubreddit(subreddit).fetch();
    return {
      title: subredditData.title,
      description: subredditData.description,
      subscribers: subredditData.subscribers,
      activeAccounts: subredditData.active_user_count,
      created: subredditData.created_utc, // Unix timestamp
      icon: subredditData.icon_img || '', // Fallback if icon is not available
      banner: subredditData.banner_img || '' // Fallback if banner is not available
    };
  } catch (error) {
    if (error.statusCode === 404) {
      console.error(`Subreddit "${subreddit}" not found.`);
      throw new Error('Subreddit not found.');
    }
    console.error("Error fetching subreddit details:", error.message);
    throw new Error('Failed to fetch subreddit details.');
  }
}

// Fetch comments from a Reddit post
async function getRedditComments(subreddit, limit) {
  try {
    const posts = await redditClient.getSubreddit(subreddit).getHot({ limit });
    const comments = [];

    for (const post of posts) {
      const submissionComments = await post.expandReplies({ limit: 10, depth: 1 });

      if (submissionComments.comments.length) {
        submissionComments.comments.forEach(comment => comments.push(comment.body));
      }
    }
    return comments;
  } catch (error) {
    console.error("Error fetching comments:", error.message);
    return [];
  }
}

// Analyze comment sentiments
function analyzeSentiments(comments) {
  const results = {
    positive: [],
    negative: [],
    neutral: []
  };

  comments.forEach(comment => {
    const analysis = sentiment.analyze(comment);
    if (analysis.score > 0) {
      results.positive.push(comment);
    } else if (analysis.score < 0) {
      results.negative.push(comment);
    } else {
      results.neutral.push(comment);
    }
  });

  return results;
}

// Route for the input form
app.get('/', (req, res) => {
  res.render('index');
});

// Route for displaying sentiment analysis results
app.post('/results', async (req, res) => {
  const { subreddit, limit } = req.body;

  try {
    // Fetch subreddit details
    const subredditDetails = await getSubredditDetails(subreddit);

    // Fetch and analyze comments
    const comments = await getRedditComments(subreddit, parseInt(limit));
    const results = analyzeSentiments(comments);

    // Render results with subreddit details
    res.render('results', { results, subreddit, limit, subredditDetails });
  } catch (error) {
    // Render the error page if subreddit is not found or another error occurs
    res.render('error', { message: error.message });
  }
});

// Start the server
const port = process.env.PORT || 3000;
app.listen(port, () => {
  console.log(`Server running on port ${port}`);
});
