package com.concept.family.app;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.regex.Pattern;

/**
 * Sorts what a child does into areas of interest -- sports, reading, art, and
 * so on -- from the words in its title: "Football practice" is sports,
 * "Helped grandma with groceries" is helping others.
 *
 * Titles are short and typed by parents and children in everyday English
 * (with a few common Indian words), so plain keyword matching is enough and
 * keeps the result explainable: a parent can always see which quests put a
 * child in a category. A title can fall into more than one area ("Bake a cake
 * with Dadi" is cooking and helping); a title that matches nothing is not
 * counted rather than guessed.
 */
public final class InterestClassifier {

    /** One area of interest: a stable key, how it is shown, and the words that point to it. */
    public record Area(String key, String label, String emoji, Pattern words, List<Idea> ideas) {}

    /** A quest a parent could set to feed an interest. */
    public record Idea(String title, int xp) {}

    private static Pattern words(String alternatives) {
        return Pattern.compile("\\b(" + alternatives + ")", Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE);
    }

    public static final List<Area> AREAS = List.of(
            new Area("academics", "Studies", "📚",
                    words("homework|home work|maths?|science|study|studies|spelling|test|exam|revis|school|worksheet|project|learn|english|hindi|kannada|tamil|essay|tables|grammar|vocab|physics|chemistry|biology|history|geography|sanskrit|french|tuition|notes"),
                    List.of(new Idea("Learn 5 new words and use them", 30), new Idea("Practise times tables for 15 minutes", 30))),
            new Area("reading", "Reading", "📖",
                    words("read|book|story|stories|library|novel|comic|magazine|newspaper"),
                    List.of(new Idea("Read a chapter and tell me about it", 40), new Idea("Visit the library and pick a book", 30))),
            new Area("sports", "Sports & fitness", "⚽",
                    words("football|soccer|cricket|run|running|jog|swim|cycl|bike|yoga|exercise|skipping|badminton|tennis|basketball|walk|gym|skat|sport|karate|taekwondo|athletic|stretch|push.?ups?|play outside|kabaddi|kho"),
                    List.of(new Idea("30 minutes of outdoor play", 30), new Idea("Practise a sport skill for 20 minutes", 30))),
            new Area("arts", "Art & craft", "🎨",
                    words("draw|paint|colou?r|craft|sketch|clay|origami|art\\b|card|design|sew|knit|rangoli|collage|decorat"),
                    List.of(new Idea("Draw a picture for someone in the family", 30), new Idea("Make a craft from things at home", 40))),
            new Area("music", "Music & dance", "🎧",
                    words("music|piano|guitar|sing|song|violin|drum|danc|keyboard|tabla|flute|veena|harmonium|choir|bharatanatyam|kathak"),
                    List.of(new Idea("Practise your instrument for 20 minutes", 30), new Idea("Learn a new song or dance step", 30))),
            new Area("science", "Science & building", "🚀",
                    words("experiment|lego|robot|coding|code|program|build|model|puzzle|chess|rubik|telescope|circuit|invent|scratch|stem"),
                    List.of(new Idea("Build something new with blocks or Lego", 30), new Idea("Do a simple kitchen science experiment", 40))),
            new Area("chores", "Home & chores", "🧹",
                    words("clean|tidy|room|bed\\b|dish|laundry|fold|sweep|mop|dust|trash|garbage|rubbish|table\\b|shoes|organi[sz]|wardrobe|cupboard|vacuum|bathroom"),
                    List.of(new Idea("Make your bed every morning this week", 20), new Idea("Tidy your desk and bag", 20))),
            new Area("cooking", "Cooking", "🍳",
                    words("cook|bake|kitchen|recipe|salad|sandwich|breakfast|lunch|dinner|tea\\b|roti|chapati|dosa|cake|meal"),
                    List.of(new Idea("Help make dinner tonight", 40), new Idea("Make a simple snack yourself", 30))),
            new Area("nature", "Nature & pets", "🌱",
                    words("plant|garden|dog|pupp|kitten|cat\\b|pet|feed|bird|fish|tree|flower|seed|compost|nature|park"),
                    List.of(new Idea("Water the plants this week", 15), new Idea("Plant a seed and look after it", 40))),
            new Area("helping", "Helping others", "🙋",
                    words("help|grandma|grandpa|nani|nana|dadi|dada|neighbou?r|sister|brother|baby|carry|grocer|share|donat|volunteer|teach(?!er)|taught|look after|care for"),
                    List.of(new Idea("Help a grandparent with something today", 30), new Idea("Teach your sibling something you know", 30))),
            new Area("games", "Games", "🎮",
                    words("game|gaming|playstation|xbox|nintendo|minecraft|roblox|board game|carrom|ludo|uno\\b|cards? game"),
                    List.of(new Idea("Play a board game with the family", 20), new Idea("Teach us your favourite game", 20))),
            new Area("habits", "Healthy habits", "✨",
                    words("brush|teeth|bath|sleep|early|drink water|eat (your )?(veg|fruit)|screen time|medit|wake up|on time"),
                    List.of(new Idea("Lights out on time every night this week", 30), new Idea("No screens for an hour after school", 30))));

    private InterestClassifier() {}

    /** Every area a title belongs to (possibly none). */
    public static List<Area> classify(String title) {
        List<Area> out = new ArrayList<>();
        if (title == null || title.isBlank()) return out;
        String t = title.toLowerCase(Locale.ROOT);
        for (Area a : AREAS) {
            if (a.words().matcher(t).find()) out.add(a);
        }
        return out;
    }
}
